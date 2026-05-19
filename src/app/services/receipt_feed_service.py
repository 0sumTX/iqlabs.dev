import base64
import hashlib
import struct
import time
from typing import Any

import requests
from solders.instruction import AccountMeta, Instruction
from solders.keypair import Keypair
from solders.pubkey import Pubkey
from solders.transaction import Transaction

from app.config import config
from core.logging import logger
from app.services.managed_wallet_service import ManagedWalletException, managed_wallet_service
from app.services.rpc_client import RpcException, RpcTimeoutException, rpc_client
from app.services.saved_feed_service import SavedFeedException, saved_feed_service
from app.services.validation_service import ValidationException, validation_service

FEED_MVP_SYSTEM_PROGRAM_ID = Pubkey.from_string("11111111111111111111111111111111")

TIP_FLOOR_VERSION = 1
TIP_FLOOR_VALUE_LEN = struct.calcsize("<IIIIIIII")
VALUE_TYPE_TIP_FLOOR = 2
VALUE_TYPE_PM32_BBO = 3
PM32_VALUE_LEN = 32
DATAFEED_TIMEOUT_SECONDS = 8
DATAFEED_POLYMARKET_TIMEOUT_SECONDS = 20
DATAFEED_RETRY_ATTEMPTS = 2
DATAFEED_RETRY_BACKOFF_SECONDS = 0.8
POLYMARKET_DEFAULT_TTL_SECONDS = 60
POLYMARKET_DEFAULT_DECIMALS = 4
POLYMARKET_DEFAULT_DISPLAY_UNIT = "prob"

FEED_MVP_VERSION = 1
FEED_MVP_OP_INIT_FEED = 0
FEED_MVP_OP_WRITE_VALUE = 1
FEED_MVP_FEED_ACCOUNT_LEN = 32
FEED_MVP_SEED_PREFIX = b"feed"
FEED_MVP_DEFAULT_TREASURY_PUBKEY_BYTES = bytes(
    [
        9,
        37,
        54,
        72,
        218,
        156,
        77,
        101,
        159,
        124,
        129,
        197,
        3,
        86,
        116,
        180,
        180,
        183,
        118,
        125,
        17,
        217,
        209,
        186,
        203,
        63,
        128,
        148,
        168,
        175,
        88,
        190,
    ]
)


class ReceiptFeedException(Exception):
    def __init__(self, message: str):
        self.message = message
        super().__init__(message)


class ReceiptFeedService:
    def list_feeds(self, user=None):
        is_authenticated = user is not None and getattr(user, "is_authenticated", False)
        owner_pubkey = None
        if is_authenticated:
            try:
                wallet = managed_wallet_service.get_for_user(user)
                owner_pubkey = Pubkey.from_string(wallet.pubkey)
            except ManagedWalletException:
                owner_pubkey = None

        feeds = []
        seen = set()
        for slug, feed in config.RECEIPT_FEEDS.items():
            feeds.append(self._serialize_feed(feed, None, owner_pubkey))
            seen.add(slug)

        datafeed_feeds = []
        if self._datafeed_base_url():
            try:
                datafeed_feeds = self._list_datafeed_feeds()
            except ReceiptFeedException as exc:
                logger.warning("datafeed list failed error=%s", exc.message)

        for feed in datafeed_feeds:
            if not isinstance(feed, dict):
                continue
            slug = feed.get("slug")
            if not slug or slug in seen:
                continue
            feeds.append(self._serialize_feed(feed, None, owner_pubkey))
            seen.add(slug)

        if is_authenticated:
            try:
                saved_feeds = saved_feed_service.list_public_feeds()
            except SavedFeedException as exc:
                logger.warning("saved feed list failed error=%s", exc.message)
                saved_feeds = []

            saved_by_slug = {
                saved.slug: saved
                for saved in saved_feeds
                if saved.slug
            }

            if saved_by_slug:
                for entry in feeds:
                    saved = saved_by_slug.pop(entry.get("slug"), None)
                    if not saved:
                        continue
                    feed_pda = self._derive_saved_feed_pda(saved)
                    if feed_pda:
                        entry["feed_pda"] = feed_pda

            for saved in saved_by_slug.values():
                feed_config = self._saved_feed_to_config(saved)
                feed_owner_pubkey = self._parse_owner_pubkey(saved.owner_pubkey)
                feeds.append(self._serialize_feed(feed_config, None, feed_owner_pubkey))

        return feeds

    def refresh_feed_preview(self, feed_slug: str) -> dict[str, Any]:
        feed = self._get_feed_config(feed_slug)
        source = feed.get("source")
        if source == "jito-tip-floor":
            tip_floor = self._fetch_tip_floor_datafeed(feed["slug"])
            return {"tip_floor": tip_floor}

        if source == "polymarket-bbo":
            yes_token = feed.get("yes_token")
            no_token = feed.get("no_token")
            if yes_token and no_token:
                snapshot = self.fetch_polymarket_snapshot(
                    {"yes_token": yes_token, "no_token": no_token}
                )
                observed_ts = int(snapshot.get("observed_ts") or 0)
                payload = {"yes": snapshot.get("yes"), "no": snapshot.get("no")}
            else:
                feed_slug = feed.get("slug")
                if not feed_slug:
                    raise ReceiptFeedException("missing feed slug")
                payload, observed_ts = self._fetch_polymarket_bbo_datafeed(feed_slug)
            return {
                "polymarket_bbo": {
                    "observed_ts": observed_ts,
                    "data": payload,
                }
            }

        raise ReceiptFeedException("preview not supported for feed")


    def _get_feed_config(self, feed_slug: str) -> dict[str, Any]:
        feed = config.RECEIPT_FEEDS.get(feed_slug)
        if feed:
            return feed

        saved_feed = saved_feed_service.get_by_slug(feed_slug)
        if saved_feed:
            return self._saved_feed_to_config(saved_feed)

        if self._datafeed_base_url():
            feed = self._get_datafeed_feed(feed_slug)
            if feed:
                return feed

        raise ReceiptFeedException("unknown feed")

    def _get_feed_program(self, feed: dict[str, Any]) -> str:
        return str(feed.get("program") or "feed-mvp")

    def _feed_account_len(self, feed: dict[str, Any]) -> int:
        program = self._get_feed_program(feed)
        if program != "feed-mvp":
            raise ReceiptFeedException("unsupported feed program")
        return FEED_MVP_FEED_ACCOUNT_LEN

    def _serialize_feed(
        self,
        feed: dict[str, Any],
        state: dict[str, Any] | None,
        owner_pubkey: Pubkey | None,
    ):
        feed_pda = None
        program = self._get_feed_program(feed)
        feed_id_hex = feed.get("feed_id_hex")
        if isinstance(feed_id_hex, str):
            try:
                feed_id = bytes.fromhex(feed_id_hex)
                if len(feed_id) == 32 and program == "feed-mvp" and owner_pubkey is not None:
                    program_id = self._load_feed_program_id()
                    feed_pda = self._derive_feed_mvp_pda(program_id, feed_id)
            except Exception:
                feed_pda = None

        payload = {
            "slug": feed["slug"],
            "name": feed["name"],
            "feed_id_hex": feed["feed_id_hex"],
            "ttl_seconds": feed["ttl_seconds"],
            "value_type": feed["value_type"],
            "decimals": feed["decimals"],
            "display_unit": feed["display_unit"],
            "source": feed.get("source"),
            "account_len": self._feed_account_len(feed),
            "required_value_len": self._required_value_len(feed),
            "state": None,
        }

        if feed_pda is not None:
            payload["feed_pda"] = str(feed_pda)

        if state is None:
            return payload

        payload["state"] = {
            "seq": state["seq"],
            "last_ts": state["last_ts"],
            "ttl_seconds": state["ttl_seconds"],
            "value_type": state["value_type"],
            "value_len": state["value_len"],
            "value_u64": state.get("value_u64"),
            "value_display": state.get("value_display"),
            "tip_floor": state.get("tip_floor"),
        }

        return payload

    def _parse_owner_pubkey(self, owner_pubkey: str | None) -> Pubkey | None:
        if not owner_pubkey:
            return None
        try:
            return Pubkey.from_string(owner_pubkey)
        except Exception:
            return None

    def _saved_feed_to_config(self, saved_feed) -> dict[str, Any]:
        return {
            "slug": saved_feed.slug,
            "name": saved_feed.name,
            "feed_id_hex": saved_feed.feed_id_hex,
            "ttl_seconds": saved_feed.ttl_seconds,
            "value_type": saved_feed.value_type,
            "decimals": saved_feed.decimals,
            "display_unit": saved_feed.display_unit or "",
            "source": saved_feed.source,
            "program": saved_feed.program,
            "yes_token": saved_feed.yes_token,
            "no_token": saved_feed.no_token,
        }

    def _derive_saved_feed_pda(self, saved_feed) -> str | None:
        program = saved_feed.program or "feed-mvp"
        if program != "feed-mvp":
            return None
        feed_id_hex = saved_feed.feed_id_hex
        if not isinstance(feed_id_hex, str):
            return None
        try:
            feed_id = bytes.fromhex(feed_id_hex)
        except ValueError:
            return None
        if len(feed_id) != 32:
            return None
        try:
            program_id = self._load_feed_program_id()
        except ReceiptFeedException:
            return None
        feed_pda = self._derive_feed_mvp_pda(program_id, feed_id)
        return str(feed_pda)

    def _first_payload_str(self, payload: dict[str, Any], *keys: str) -> str | None:
        for key in keys:
            value = payload.get(key)
            if isinstance(value, str):
                stripped = value.strip()
                if stripped:
                    return stripped
        return None

    def _build_polymarket_slug(self, payload: dict[str, Any], feed_id_hex: str) -> str:
        slug = self._first_payload_str(payload, "slug", "feed_slug", "feedSlug")
        if slug:
            return slug
        event_slug = self._first_payload_str(payload, "event_slug", "eventSlug")
        market_id = self._first_payload_str(payload, "market_id", "marketId")
        if event_slug and market_id:
            return f"pm-{event_slug}-{market_id}"
        if event_slug:
            return f"pm-{event_slug}"
        short_id = feed_id_hex[:12] if feed_id_hex else "unknown"
        return f"pm-{short_id}"

    def _build_polymarket_name(self, payload: dict[str, Any], slug: str, feed_id_hex: str) -> str:
        name = self._first_payload_str(payload, "name", "question", "event_title", "eventTitle")
        if name:
            return name
        if slug:
            return slug
        short_id = feed_id_hex[:8] if feed_id_hex else "feed"
        return f"Polymarket feed {short_id}"

    def _required_value_len(self, feed: dict[str, Any]) -> int:
        value_type = feed.get("value_type")
        if value_type == VALUE_TYPE_TIP_FLOOR:
            return TIP_FLOOR_VALUE_LEN
        if value_type == VALUE_TYPE_PM32_BBO:
            return PM32_VALUE_LEN
        if value_type == 1:
            return 8
        return 0

    def _datafeed_base_url(self) -> str | None:
        raw = config.DATAFEED_URL
        if not raw:
            return None
        return raw.rstrip("/")

    def _fetch_datafeed_json(
        self,
        path: str,
        *,
        method: str = "GET",
        payload: dict[str, Any] | None = None,
        timeout_seconds: float | None = None,
    ) -> dict[str, Any]:
        base_url = self._datafeed_base_url()
        if not base_url:
            raise ReceiptFeedException("datafeed not configured")
        url = f"{base_url}{path}"
        timeout = DATAFEED_TIMEOUT_SECONDS if timeout_seconds is None else timeout_seconds
        last_error = None
        for attempt in range(1, DATAFEED_RETRY_ATTEMPTS + 1):
            try:
                if method == "GET":
                    resp = requests.get(url, timeout=timeout)
                elif method == "POST":
                    resp = requests.post(
                        url,
                        json=payload or {},
                        timeout=timeout,
                    )
                else:
                    raise ReceiptFeedException("unsupported datafeed method")
                resp.raise_for_status()
                payload = resp.json()
                last_error = None
                break
            except (requests.RequestException, ValueError) as exc:
                last_error = exc
                if isinstance(exc, requests.HTTPError):
                    status_code = (
                        exc.response.status_code if exc.response is not None else None
                    )
                    if status_code is not None and status_code < 500:
                        break
                if attempt < DATAFEED_RETRY_ATTEMPTS:
                    logger.warning(
                        "datafeed request failed attempt=%s/%s path=%s error=%s",
                        attempt,
                        DATAFEED_RETRY_ATTEMPTS,
                        path,
                        exc,
                    )
                    time.sleep(DATAFEED_RETRY_BACKOFF_SECONDS)

        if last_error is not None:
            raise ReceiptFeedException(f"datafeed request failed: {last_error}") from last_error
        if not isinstance(payload, dict):
            raise ReceiptFeedException("datafeed response invalid shape")
        return payload

    def _list_datafeed_feeds(self) -> list[dict[str, Any]]:
        payload = self._fetch_datafeed_json("/feeds")
        feeds = payload.get("feeds")
        if not isinstance(feeds, list):
            raise ReceiptFeedException("datafeed feeds invalid shape")
        return [feed for feed in feeds if isinstance(feed, dict)]

    def _get_datafeed_feed(self, feed_slug: str) -> dict[str, Any]:
        payload = self._fetch_datafeed_json(f"/feeds/{feed_slug}")
        feed = payload.get("feed")
        if not isinstance(feed, dict):
            raise ReceiptFeedException("datafeed feed invalid shape")
        feed.pop("state", None)
        return feed

    def _fetch_datafeed_latest(self, feed_slug: str) -> dict[str, Any]:
        payload = self._fetch_datafeed_json(f"/feeds/{feed_slug}/latest")
        if not isinstance(payload.get("data"), dict):
            raise ReceiptFeedException("datafeed latest invalid shape")
        return payload

    def _fetch_tip_floor_datafeed(self, feed_slug: str) -> dict[str, int]:
        payload = self._fetch_datafeed_latest(feed_slug)
        data = payload.get("data")
        if not isinstance(data, dict):
            raise ReceiptFeedException("datafeed tip floor invalid shape")
        unix_ts = data.get("unix_ts")
        if not isinstance(unix_ts, int):
            raise ReceiptFeedException("datafeed tip floor missing unix_ts")
        return data

    def _fetch_polymarket_bbo_datafeed(self, feed_slug: str) -> tuple[dict[str, Any], int]:
        payload = self._fetch_datafeed_latest(feed_slug)
        data = payload.get("data")
        observed_ts = payload.get("observed_ts")
        if not isinstance(data, dict):
            raise ReceiptFeedException("datafeed polymarket invalid shape")
        if not isinstance(observed_ts, (int, float)):
            raise ReceiptFeedException("datafeed polymarket missing observed_ts")
        if not isinstance(data.get("yes"), dict) or not isinstance(data.get("no"), dict):
            raise ReceiptFeedException("datafeed polymarket missing bbo")
        return data, int(observed_ts)

    def resolve_polymarket_url(self, payload: dict[str, Any]) -> dict[str, Any]:
        validation_service.require_fields_not_empty(payload, ["url"])
        url = payload["url"].strip()
        result = self._fetch_datafeed_json(
            "/polymarket/resolve",
            method="POST",
            payload={"url": url},
            timeout_seconds=DATAFEED_POLYMARKET_TIMEOUT_SECONDS,
        )
        markets = result.get("markets")
        if not isinstance(markets, list):
            raise ReceiptFeedException("polymarket resolve invalid shape")
        return result

    def fetch_polymarket_snapshot(self, payload: dict[str, Any]) -> dict[str, Any]:
        validation_service.require_fields_not_empty(payload, ["yes_token", "no_token"])
        yes_token = payload["yes_token"].strip()
        no_token = payload["no_token"].strip()
        result = self._fetch_datafeed_json(
            "/polymarket/snapshot",
            method="POST",
            payload={"yes_token": yes_token, "no_token": no_token},
            timeout_seconds=DATAFEED_POLYMARKET_TIMEOUT_SECONDS,
        )
        if not isinstance(result.get("observed_ts"), (int, float)):
            raise ReceiptFeedException("polymarket snapshot missing observed_ts")
        if not isinstance(result.get("yes"), dict) or not isinstance(result.get("no"), dict):
            raise ReceiptFeedException("polymarket snapshot invalid shape")
        return result

    def save_polymarket_feed(self, payload: dict[str, Any], user) -> dict[str, Any]:
        if user is None:
            raise ReceiptFeedException("missing user")
        validation_service.require_fields_not_empty(payload, ["yes_token", "no_token"])

        yes_token = payload["yes_token"].strip()
        no_token = payload["no_token"].strip()

        try:
            wallet = managed_wallet_service.get_for_user(user)
        except ManagedWalletException as exc:
            raise ReceiptFeedException(exc.message) from exc

        feed_pda_str = payload.get("feed_pda")
        feed_pda = feed_pda_str.strip() if isinstance(feed_pda_str, str) else ""
        if feed_pda:
            try:
                validation_service.validate_pda(feed_pda)
            except ValidationException as exc:
                raise ReceiptFeedException(exc.message) from exc

        feed_id_hex = hashlib.sha256(f"{yes_token}:{no_token}".encode("utf-8")).hexdigest()
        feed_id = bytes.fromhex(feed_id_hex)
        if len(feed_id) != 32:
            raise ReceiptFeedException("invalid feed id")

        owner_pubkey = Pubkey.from_string(wallet.pubkey)
        program_id = self._load_feed_program_id()
        expected_pda = self._derive_feed_mvp_pda(program_id, feed_id)
        if feed_pda:
            feed_pubkey = Pubkey.from_string(feed_pda)
            if feed_pubkey != expected_pda:
                raise ReceiptFeedException("feed pda does not match feed id")

        feed_slug = self._build_polymarket_slug(payload, feed_id_hex)
        feed_name = self._build_polymarket_name(payload, feed_slug, feed_id_hex)
        try:
            saved = saved_feed_service.upsert_feed(
                slug=feed_slug,
                name=feed_name,
                feed_id_hex=feed_id_hex,
                ttl_seconds=POLYMARKET_DEFAULT_TTL_SECONDS,
                value_type=VALUE_TYPE_PM32_BBO,
                decimals=POLYMARKET_DEFAULT_DECIMALS,
                display_unit=POLYMARKET_DEFAULT_DISPLAY_UNIT,
                source="polymarket-bbo",
                program="feed-mvp",
                owner_pubkey=str(owner_pubkey),
                yes_token=yes_token,
                no_token=no_token,
                created_by=user,
            )
        except SavedFeedException as exc:
            raise ReceiptFeedException(exc.message) from exc

        return {
            "slug": saved.slug,
            "name": saved.name,
            "feed_id_hex": saved.feed_id_hex,
            "feed_pda": str(expected_pda),
        }

    def publish_polymarket_snapshot(self, payload: dict[str, Any], user) -> dict[str, Any]:
        if user is None:
            raise ReceiptFeedException("missing user")
        validation_service.require_fields_not_empty(payload, ["yes_token", "no_token"])

        yes_token = payload["yes_token"].strip()
        no_token = payload["no_token"].strip()

        feed_pda_str = payload.get("feed_pda")
        feed_pda = feed_pda_str.strip() if isinstance(feed_pda_str, str) else ""
        if feed_pda:
            try:
                validation_service.validate_pda(feed_pda)
            except ValidationException as exc:
                raise ReceiptFeedException(exc.message) from exc
            feed_pubkey = Pubkey.from_string(feed_pda)
        else:
            feed_pubkey = None

        feed_id_hex = hashlib.sha256(f"{yes_token}:{no_token}".encode("utf-8")).hexdigest()
        feed_id = bytes.fromhex(feed_id_hex)
        if len(feed_id) != 32:
            raise ReceiptFeedException("invalid feed id")

        try:
            payer = managed_wallet_service.get_keypair_for_user(user)
        except ManagedWalletException as exc:
            raise ReceiptFeedException(exc.message) from exc

        program_id = self._load_feed_program_id()
        expected_pda = self._derive_feed_mvp_pda(program_id, feed_id)
        if feed_pubkey is not None and feed_pubkey != expected_pda:
            raise ReceiptFeedException("feed pda does not match feed id")

        feed_slug = self._build_polymarket_slug(payload, feed_id_hex)
        feed_name = self._build_polymarket_name(payload, feed_slug, feed_id_hex)
        try:
            saved_feed_service.upsert_feed(
                slug=feed_slug,
                name=feed_name,
                feed_id_hex=feed_id_hex,
                ttl_seconds=POLYMARKET_DEFAULT_TTL_SECONDS,
                value_type=VALUE_TYPE_PM32_BBO,
                decimals=POLYMARKET_DEFAULT_DECIMALS,
                display_unit=POLYMARKET_DEFAULT_DISPLAY_UNIT,
                source="polymarket-bbo",
                program="feed-mvp",
                owner_pubkey=str(payer.pubkey()),
                yes_token=yes_token,
                no_token=no_token,
                created_by=user,
            )
        except SavedFeedException as exc:
            logger.warning("saved feed upsert failed error=%s", exc.message)

        snapshot = self.fetch_polymarket_snapshot({"yes_token": yes_token, "no_token": no_token})
        observed_ts = int(snapshot.get("observed_ts") or 0)
        value_bytes = self._pack_pm32_bbo_sz_v1(snapshot, observed_ts)

        feed = {"feed_id_hex": feed_id_hex}
        return self._publish_feed_mvp_to_pda(
            feed=feed,
            payer=payer,
            feed_pubkey=expected_pda,
            value_bytes=value_bytes,
            snapshot_ts=observed_ts,
        )

    def publish_feed_to_pda(self, feed_slug: str, user, feed_pda: str | None) -> dict[str, Any]:
        if user is None:
            raise ReceiptFeedException("missing user")
        feed = self._get_feed_config(feed_slug)
        feed_id = bytes.fromhex(feed["feed_id_hex"])
        if len(feed_id) != 32:
            raise ReceiptFeedException("invalid feed id")

        if self._get_feed_program(feed) != "feed-mvp":
            raise ReceiptFeedException("unsupported feed program")

        feed_pda_str = feed_pda.strip() if isinstance(feed_pda, str) else ""
        if feed_pda_str:
            try:
                validation_service.validate_pda(feed_pda_str)
            except ValidationException as exc:
                raise ReceiptFeedException(exc.message) from exc
            feed_pubkey = Pubkey.from_string(feed_pda_str)
        else:
            feed_pubkey = None

        try:
            payer = managed_wallet_service.get_keypair_for_user(user)
        except ManagedWalletException as exc:
            raise ReceiptFeedException(exc.message) from exc

        program_id = self._load_feed_program_id()
        expected_pda = self._derive_feed_mvp_pda(program_id, feed_id)
        if feed_pubkey is not None and feed_pubkey != expected_pda:
            raise ReceiptFeedException("feed pda does not match feed id")
        return self._publish_feed_mvp_to_pda(feed, payer, expected_pda)

    def _publish_feed_mvp_to_pda(
        self,
        feed: dict[str, Any],
        payer: Keypair,
        feed_pubkey: Pubkey,
        *,
        value_bytes: bytes | None = None,
        snapshot_ts: int | None = None,
    ) -> dict[str, Any]:
        program_id = self._load_feed_program_id()
        feed_id = bytes.fromhex(feed["feed_id_hex"])

        account_data = self._get_account_data(feed_pubkey)
        needs_init = account_data is None
        if account_data is not None and len(account_data) != FEED_MVP_FEED_ACCOUNT_LEN:
            raise ReceiptFeedException(
                f"feed account size {len(account_data)} bytes; expected {FEED_MVP_FEED_ACCOUNT_LEN}"
            )

        if value_bytes is None or snapshot_ts is None:
            value_bytes, snapshot_ts = self._fetch_feed_value(feed)
        if len(value_bytes) != FEED_MVP_FEED_ACCOUNT_LEN:
            raise ReceiptFeedException("feed value must be 32 bytes")

        treasury_pubkey = self._load_feed_mvp_treasury_pubkey()
        instructions = []
        if needs_init:
            rent_lamports = rpc_client.get_minimum_balance_for_rent_exemption(
                FEED_MVP_FEED_ACCOUNT_LEN
            )
            init_ix = self._build_feed_mvp_init_feed_ix(
                program_id=program_id,
                owner_pubkey=payer.pubkey(),
                feed_pda=feed_pubkey,
                feed_id=feed_id,
                rent_lamports=rent_lamports,
                treasury_pubkey=treasury_pubkey,
            )
            instructions.append(init_ix)

        write_ix = self._build_feed_mvp_write_value_ix(
            program_id=program_id,
            owner_pubkey=payer.pubkey(),
            feed_pda=feed_pubkey,
            feed_id=feed_id,
            value=value_bytes,
            treasury_pubkey=treasury_pubkey,
        )
        instructions.append(write_ix)

        tx = Transaction.new_with_payer(instructions, payer.pubkey())
        try:
            signature = rpc_client.sign_and_send_transaction(tx, payer)
        except RpcException as exc:
            message = str(exc)
            if "AccountNotFound" in message or "Attempt to debit an account" in message:
                raise ReceiptFeedException("payer wallet has no SOL to pay transaction fees") from exc
            if "insufficient funds" in message or "InsufficientFunds" in message:
                raise ReceiptFeedException("payer wallet has insufficient SOL to pay transaction fees") from exc
            raise ReceiptFeedException(f"rpc error submitting transaction: {message}") from exc

        return {
            "signature": signature,
            "seq": snapshot_ts,
            "feed_id_hex": feed["feed_id_hex"],
            "updated_at": snapshot_ts,
            "feed_pda": str(feed_pubkey),
        }

    def _load_feed_program_id(self) -> Pubkey:
        raw = config.FEED_PROGRAM_ID
        if not raw:
            raise ReceiptFeedException("feed program id not configured")
        try:
            return Pubkey.from_string(raw)
        except Exception as exc:
            raise ReceiptFeedException("invalid feed program id") from exc

    def _load_feed_mvp_treasury_pubkey(self) -> Pubkey:
        raw = config.FEED_MVP_TREASURY_PUBKEY
        if raw:
            try:
                return Pubkey.from_string(raw)
            except Exception as exc:
                raise ReceiptFeedException("invalid feed mvp treasury pubkey") from exc
        return Pubkey.from_bytes(FEED_MVP_DEFAULT_TREASURY_PUBKEY_BYTES)

    def _derive_feed_mvp_pda(self, program_id: Pubkey, feed_id: bytes) -> Pubkey:
        feed_pda, _ = Pubkey.find_program_address(
            [FEED_MVP_SEED_PREFIX, feed_id],
            program_id,
        )
        return feed_pda

    def _fetch_feed_value(self, feed: dict[str, Any]) -> tuple[bytes, int]:
        source = feed.get("source")
        if source == "jito-tip-floor":
            feed_slug = feed.get("slug")
            if not feed_slug:
                raise ReceiptFeedException("missing feed slug")
            tip_floor = self._fetch_tip_floor_datafeed(feed_slug)
            return self._build_tip_floor_value(tip_floor), tip_floor["unix_ts"]

        if source == "polymarket-bbo":
            yes_token = feed.get("yes_token")
            no_token = feed.get("no_token")
            if yes_token and no_token:
                snapshot = self.fetch_polymarket_snapshot(
                    {"yes_token": yes_token, "no_token": no_token}
                )
                observed_ts = int(snapshot.get("observed_ts") or 0)
                payload = {"yes": snapshot.get("yes"), "no": snapshot.get("no")}
            else:
                feed_slug = feed.get("slug")
                if not feed_slug:
                    raise ReceiptFeedException("missing feed slug")
                payload, observed_ts = self._fetch_polymarket_bbo_datafeed(feed_slug)
            value_bytes = self._pack_pm32_bbo_sz_v1(payload, observed_ts)
            return value_bytes, observed_ts

        raise ReceiptFeedException("unknown feed source")

    def _build_tip_floor_value(self, tip_floor: dict[str, int]) -> bytes:
        return struct.pack(
            "<IIIIIIII",
            TIP_FLOOR_VERSION,
            tip_floor["unix_ts"],
            tip_floor["p25"],
            tip_floor["p50"],
            tip_floor["p75"],
            tip_floor["p95"],
            tip_floor["p99"],
            tip_floor["ema_p50"],
        )

    def _pack_pm32_bbo_sz_v1(self, bbo_payload: dict[str, Any], ts_s: int) -> bytes:
        def price_to_bps(p: float, present: bool, missing_bit: int) -> int:
            nonlocal flags
            if not present:
                flags |= 1 << missing_bit
                return 0xFFFF
            try:
                v = int(round(float(p) * 10_000))
            except Exception:
                flags |= 1 << missing_bit
                return 0xFFFF
            if v < 0:
                flags |= 1 << 4
                v = 0
            if v > 10_000:
                flags |= 1 << 4
                v = 10_000
            return v

        def size_to_centi(s: float, present: bool) -> int:
            nonlocal flags
            if not present:
                return 0
            try:
                v = int(round(float(s) * 100))
            except Exception:
                flags |= 1 << 4
                return 0
            if v < 0:
                flags |= 1 << 4
                v = 0
            if v > 0xFFFFFFFF:
                flags |= 1 << 4
                v = 0xFFFFFFFF
            return v

        flags = 0

        yes = bbo_payload.get("yes") or {}
        no = bbo_payload.get("no") or {}

        yes_bid = float(yes.get("bid") or 0.0)
        yes_ask = float(yes.get("ask") or 0.0)
        no_bid = float(no.get("bid") or 0.0)
        no_ask = float(no.get("ask") or 0.0)

        yes_bid_sz = float(yes.get("bid_sz") or 0.0)
        yes_ask_sz = float(yes.get("ask_sz") or 0.0)
        no_bid_sz = float(no.get("bid_sz") or 0.0)
        no_ask_sz = float(no.get("ask_sz") or 0.0)

        yes_bid_present = yes_bid_sz > 0
        yes_ask_present = yes_ask_sz > 0
        no_bid_present = no_bid_sz > 0
        no_ask_present = no_ask_sz > 0

        ts_u32 = int(ts_s) & 0xFFFFFFFF

        yes_bid_bps = price_to_bps(yes_bid, yes_bid_present, missing_bit=0)
        yes_ask_bps = price_to_bps(yes_ask, yes_ask_present, missing_bit=1)
        no_bid_bps = price_to_bps(no_bid, no_bid_present, missing_bit=2)
        no_ask_bps = price_to_bps(no_ask, no_ask_present, missing_bit=3)

        yes_bid_sz_c = size_to_centi(yes_bid_sz, yes_bid_present)
        yes_ask_sz_c = size_to_centi(yes_ask_sz, yes_ask_present)
        no_bid_sz_c = size_to_centi(no_bid_sz, no_bid_present)
        no_ask_sz_c = size_to_centi(no_ask_sz, no_ask_present)

        packed = struct.pack(
            "<HHIHHHHIIII",
            1,
            flags,
            ts_u32,
            yes_bid_bps,
            yes_ask_bps,
            no_bid_bps,
            no_ask_bps,
            yes_bid_sz_c,
            yes_ask_sz_c,
            no_bid_sz_c,
            no_ask_sz_c,
        )

        if len(packed) != PM32_VALUE_LEN:
            raise ReceiptFeedException("pm32 packing invalid length")

        return packed

    def _build_feed_mvp_write_value_ix(
        self,
        *,
        program_id: Pubkey,
        owner_pubkey: Pubkey,
        feed_pda: Pubkey,
        feed_id: bytes,
        value: bytes,
        treasury_pubkey: Pubkey,
    ) -> Instruction:
        if len(feed_id) != 32:
            raise ReceiptFeedException("invalid feed id")
        if len(value) != FEED_MVP_FEED_ACCOUNT_LEN:
            raise ReceiptFeedException("feed value must be 32 bytes")

        data = bytearray(2 + len(feed_id) + len(value))
        data[0] = FEED_MVP_VERSION
        data[1] = FEED_MVP_OP_WRITE_VALUE
        data[2:34] = feed_id
        data[34:66] = value

        return Instruction(
            program_id=program_id,
            accounts=[
                AccountMeta(pubkey=owner_pubkey, is_signer=True, is_writable=True),
                AccountMeta(pubkey=feed_pda, is_signer=False, is_writable=True),
                AccountMeta(pubkey=treasury_pubkey, is_signer=False, is_writable=True),
                AccountMeta(pubkey=FEED_MVP_SYSTEM_PROGRAM_ID, is_signer=False, is_writable=False),
            ],
            data=bytes(data),
        )

    def _build_feed_mvp_init_feed_ix(
        self,
        *,
        program_id: Pubkey,
        owner_pubkey: Pubkey,
        feed_pda: Pubkey,
        feed_id: bytes,
        rent_lamports: int,
        treasury_pubkey: Pubkey,
    ) -> Instruction:
        if len(feed_id) != 32:
            raise ReceiptFeedException("invalid feed id")
        if rent_lamports < 0:
            raise ReceiptFeedException("invalid rent lamports")

        data = bytearray(2 + len(feed_id) + 8)
        data[0] = FEED_MVP_VERSION
        data[1] = FEED_MVP_OP_INIT_FEED
        data[2:34] = feed_id
        data[34:42] = int(rent_lamports).to_bytes(8, "little")

        return Instruction(
            program_id=program_id,
            accounts=[
                AccountMeta(pubkey=owner_pubkey, is_signer=True, is_writable=True),
                AccountMeta(pubkey=feed_pda, is_signer=False, is_writable=True),
                AccountMeta(pubkey=treasury_pubkey, is_signer=False, is_writable=True),
                AccountMeta(pubkey=FEED_MVP_SYSTEM_PROGRAM_ID, is_signer=False, is_writable=False),
            ],
            data=bytes(data),
        )

    def _get_account_data(self, pubkey: Pubkey) -> bytes | None:
        try:
            resp = rpc_client.get_account_info_full(str(pubkey))
        except (RpcException, RpcTimeoutException) as exc:
            raise ReceiptFeedException(f"rpc error fetching account: {exc}") from exc

        value = resp.get("value")
        if not value:
            return None

        data = value.get("data")
        if isinstance(data, list) and data:
            data = data[0]

        if not data:
            return None

        try:
            return base64.b64decode(data)
        except Exception as exc:
            raise ReceiptFeedException("invalid account data") from exc


receipt_feed_service = ReceiptFeedService()
