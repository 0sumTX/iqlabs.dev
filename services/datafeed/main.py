from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import os
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from typing import Any
from urllib.parse import urlparse

import requests
import websockets
from dotenv import load_dotenv
from fastapi import Body, FastAPI, HTTPException

load_dotenv()

LOG_LEVEL = os.environ.get("LOG_LEVEL", "INFO").upper()
logging.basicConfig(level=LOG_LEVEL)
logger = logging.getLogger("datafeed")

JITO_TIP_FLOOR_URL = "https://bundles.jito.wtf/api/v1/bundles/tip_floor"
JITO_TIP_STREAM_URL = "wss://bundles.jito.wtf/api/v1/bundles/tip_stream"
EVENT_API_BASE = "https://gamma-api.polymarket.com/events/slug"
CLOB_BOOK = "https://clob.polymarket.com/book"
WSS_BASE = "wss://ws-subscriptions-clob.polymarket.com"
WSS_MARKET_PATH = "/ws/market"

JITO_HTTP_TIMEOUT_SECONDS = float(os.environ.get("JITO_HTTP_TIMEOUT_SECONDS", "8"))
JITO_FETCH_TIMEOUT_SECONDS = float(os.environ.get("JITO_FETCH_TIMEOUT_SECONDS", "10"))
JITO_WS_RECONNECT_SECONDS = float(os.environ.get("JITO_WS_RECONNECT_SECONDS", "3"))
POLYMARKET_RECONNECT_SECONDS = float(os.environ.get("POLYMARKET_RECONNECT_SECONDS", "3"))
POLYMARKET_TTL_SECONDS = int(os.environ.get("POLYMARKET_TTL_SECONDS", "10"))
POLYMARKET_RESOLVE_CACHE_SECONDS = int(os.environ.get("POLYMARKET_RESOLVE_CACHE_SECONDS", "900"))
POLYMARKET_SNAPSHOT_CACHE_SECONDS = int(os.environ.get("POLYMARKET_SNAPSHOT_CACHE_SECONDS", "20"))

TIP_FLOOR_VERSION = 1
TIP_FLOOR_SCALE = Decimal("1000000000")

VALUE_TYPE_TIP_FLOOR = 2
VALUE_TYPE_PM32_BBO = 3

DEFAULT_POLYMARKET_EVENT_URLS: list[str] = []

HTTP_SESSION = requests.Session()

_RESOLVE_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
_SNAPSHOT_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}


def _cache_get(cache: dict[str, tuple[float, dict[str, Any]]], key: str) -> dict[str, Any] | None:
    cached = cache.get(key)
    if not cached:
        return None
    expires_at, value = cached
    if expires_at <= time.time():
        cache.pop(key, None)
        return None
    return value


def _cache_set(
    cache: dict[str, tuple[float, dict[str, Any]]],
    key: str,
    value: dict[str, Any],
    ttl_seconds: int,
) -> None:
    if ttl_seconds <= 0:
        return
    cache[key] = (time.time() + ttl_seconds, value)


@dataclass
class FeedDefinition:
    slug: str
    name: str
    source: str
    ttl_seconds: int
    value_type: int
    decimals: int
    display_unit: str
    program: str
    feed_id_hex: str | None = None
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class FeedState:
    observed_ts: int | None = None
    data: dict[str, Any] | None = None


@dataclass
class PolymarketMarket:
    feed: FeedDefinition
    yes_token: str
    no_token: str
    event_slug: str
    market_id: str | None
    question: str
    mkey: str


class FeedStore:
    def __init__(self) -> None:
        self._states: dict[str, FeedState] = {}
        self._lock = asyncio.Lock()

    async def set(self, slug: str, observed_ts: int, data: dict[str, Any]) -> None:
        async with self._lock:
            state = self._states.get(slug)
            if state is None:
                state = FeedState()
                self._states[slug] = state
            state.observed_ts = observed_ts
            state.data = data

    def get(self, slug: str) -> FeedState | None:
        return self._states.get(slug)


def feed_id_hex(slug: str) -> str:
    return hashlib.sha256(slug.encode("utf-8")).hexdigest()


def load_polymarket_event_urls() -> list[str]:
    raw = os.environ.get("POLYMARKET_EVENT_URLS", "")
    if raw.strip():
        return [item.strip() for item in raw.split(",") if item.strip()]
    return list(DEFAULT_POLYMARKET_EVENT_URLS)


def slug_from_url(url: str) -> str:
    path = urlparse(url).path
    parts = path.strip("/").split("/")
    if len(parts) < 2 or parts[0] != "event":
        raise ValueError("invalid polymarket event url")
    return parts[1]


def normalize_clob_token_ids(value: Any) -> list[str] | None:
    if value is None:
        return None
    if isinstance(value, list):
        return value
    if isinstance(value, str):
        try:
            parsed = json.loads(value)
            if isinstance(parsed, list):
                return parsed
        except json.JSONDecodeError:
            return None
    return None


def _market_is_visible(market: dict[str, Any]) -> bool:
    if market.get("active") is False or market.get("is_active") is False:
        return False
    if market.get("closed") is True or market.get("is_closed") is True:
        return False
    if market.get("archived") is True or market.get("is_archived") is True:
        return False
    if market.get("acceptingOrders") is False or market.get("accepting_orders") is False:
        return False
    status = market.get("status") or market.get("state")
    if isinstance(status, str) and status.lower() in {"closed", "resolved", "archived"}:
        return False
    visibility = market.get("visibility")
    if isinstance(visibility, str) and visibility.lower() in {"hidden", "internal", "private"}:
        return False
    return True


def fetch_event(slug: str) -> dict[str, Any]:
    resp = HTTP_SESSION.get(f"{EVENT_API_BASE}/{slug}", timeout=15)
    resp.raise_for_status()
    payload = resp.json()
    if not isinstance(payload, dict):
        raise ValueError("polymarket event response invalid shape")
    return payload


def clob_book(token_id: str) -> dict[str, Any]:
    resp = HTTP_SESSION.get(CLOB_BOOK, params={"token_id": token_id}, timeout=5)
    resp.raise_for_status()
    payload = resp.json()
    if not isinstance(payload, dict):
        raise ValueError("polymarket book response invalid shape")
    return payload


def _parse_book_level(level: Any) -> tuple[float | None, float | None]:
    if isinstance(level, dict):
        price = level.get("price")
        size = level.get("size")
    elif isinstance(level, (list, tuple)) and len(level) >= 2:
        price, size = level[0], level[1]
    else:
        return None, None
    try:
        return float(price), float(size or 0)
    except (TypeError, ValueError):
        return None, None


def bbo_from_book(book: dict) -> dict[str, float]:
    if not isinstance(book, dict):
        return {"bid": 0.0, "ask": 0.0, "bid_sz": 0.0, "ask_sz": 0.0}

    bids = book.get("bids") or book.get("buys") or []
    asks = book.get("asks") or book.get("sells") or []

    best_bid = None
    best_bid_sz = 0.0
    for level in bids:
        price, size = _parse_book_level(level)
        if price is None:
            continue
        if best_bid is None or price > best_bid:
            best_bid = price
            best_bid_sz = float(size or 0)
        elif price == best_bid:
            best_bid_sz += float(size or 0)

    best_ask = None
    best_ask_sz = 0.0
    for level in asks:
        price, size = _parse_book_level(level)
        if price is None:
            continue
        if best_ask is None or price < best_ask:
            best_ask = price
            best_ask_sz = float(size or 0)
        elif price == best_ask:
            best_ask_sz += float(size or 0)

    return {
        "bid": round(float(best_bid) if best_bid is not None else 0.0, 6),
        "ask": round(float(best_ask) if best_ask is not None else 0.0, 6),
        "bid_sz": round(best_bid_sz, 6),
        "ask_sz": round(best_ask_sz, 6),
    }


def mkey_from_tokens(yes_token: str, no_token: str) -> str:
    raw = f"{yes_token}:{no_token}".encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


@dataclass
class OrderBookState:
    bids: dict[float, float]
    asks: dict[float, float]
    initialized: bool = False

    @staticmethod
    def _to_levels(levels: Any) -> dict[float, float]:
        out: dict[float, float] = {}
        for level in levels or []:
            price, size = _parse_book_level(level)
            if price is None:
                continue
            sz = float(size or 0.0)
            if sz <= 0:
                continue
            out[float(price)] = out.get(float(price), 0.0) + sz
        return out

    def apply_snapshot(self, bids_levels: Any, asks_levels: Any) -> None:
        self.bids = self._to_levels(bids_levels)
        self.asks = self._to_levels(asks_levels)
        self.initialized = True

    def apply_price_change(self, side: str, price: str, size: str) -> None:
        try:
            p = float(price)
            s = float(size)
        except (TypeError, ValueError):
            return
        book = self.bids if side == "BUY" else self.asks
        if s <= 0:
            book.pop(p, None)
        else:
            book[p] = s
        self.initialized = True

    def min_book(self) -> dict[str, list[dict[str, float]]]:
        bid_p = max(self.bids.keys(), default=None)
        ask_p = min(self.asks.keys(), default=None)

        bids = []
        asks = []
        if bid_p is not None:
            bids.append({"price": bid_p, "size": self.bids.get(bid_p, 0.0)})
        if ask_p is not None:
            asks.append({"price": ask_p, "size": self.asks.get(ask_p, 0.0)})

        return {"bids": bids, "asks": asks}


def ws_url_market() -> str:
    return f"{WSS_BASE}{WSS_MARKET_PATH}"


def _ws_extract_book_levels(msg: dict) -> tuple[list, list] | None:
    bids = msg.get("bids") or msg.get("buys")
    asks = msg.get("asks") or msg.get("sells")
    if bids is None and asks is None:
        return None
    return bids or [], asks or []


def _ws_iter_messages(raw: str) -> list[dict]:
    try:
        msg = json.loads(raw)
    except Exception:
        return []
    if isinstance(msg, dict):
        return [msg]
    if isinstance(msg, list):
        return [item for item in msg if isinstance(item, dict)]
    return []


async def build_polymarket_snapshot(yes_token: str, no_token: str) -> dict[str, Any]:
    yes_book, no_book = await asyncio.gather(
        asyncio.to_thread(clob_book, yes_token),
        asyncio.to_thread(clob_book, no_token),
    )
    yes_bbo = bbo_from_book(yes_book)
    no_bbo = bbo_from_book(no_book)
    return {
        "observed_ts": int(time.time()),
        "yes": yes_bbo,
        "no": no_bbo,
    }


def _encode_tip_floor_value(raw_value: Any, field: str) -> int:
    if raw_value is None:
        raise ValueError(f"tip floor missing {field}")
    try:
        numeric = Decimal(str(raw_value))
    except (InvalidOperation, TypeError) as exc:
        raise ValueError(f"tip floor invalid {field}") from exc

    scaled = int(numeric * TIP_FLOOR_SCALE)
    if scaled < 0 or scaled > 0xFFFFFFFF:
        raise ValueError(f"tip floor {field} out of range")
    return scaled


def parse_jito_tip_floor_payload(payload: Any) -> dict[str, int]:
    data: Any = payload
    if isinstance(payload, dict):
        if isinstance(payload.get("data"), list):
            data = payload["data"][0] if payload["data"] else None
        elif isinstance(payload.get("data"), dict):
            data = payload["data"]
        elif isinstance(payload.get("result"), list):
            data = payload["result"][0] if payload["result"] else None
        elif isinstance(payload.get("result"), dict):
            data = payload["result"]
    elif isinstance(payload, list):
        data = payload[0] if payload else None

    if not isinstance(data, dict):
        raise ValueError("jito tip_floor response invalid shape")

    unix_ts = int(time.time())
    raw_time = data.get("time")
    if raw_time:
        try:
            parsed = datetime.fromisoformat(str(raw_time).replace("Z", "+00:00"))
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=timezone.utc)
            unix_ts = int(parsed.timestamp())
        except ValueError:
            pass

    return {
        "version": TIP_FLOOR_VERSION,
        "unix_ts": unix_ts,
        "p25": _encode_tip_floor_value(data.get("landed_tips_25th_percentile"), "landed_tips_25th_percentile"),
        "p50": _encode_tip_floor_value(data.get("landed_tips_50th_percentile"), "landed_tips_50th_percentile"),
        "p75": _encode_tip_floor_value(data.get("landed_tips_75th_percentile"), "landed_tips_75th_percentile"),
        "p95": _encode_tip_floor_value(data.get("landed_tips_95th_percentile"), "landed_tips_95th_percentile"),
        "p99": _encode_tip_floor_value(data.get("landed_tips_99th_percentile"), "landed_tips_99th_percentile"),
        "ema_p50": _encode_tip_floor_value(
            data.get("ema_landed_tips_50th_percentile"),
            "ema_landed_tips_50th_percentile",
        ),
    }


def fetch_jito_tip_floor() -> dict[str, int]:
    resp = requests.get(JITO_TIP_FLOOR_URL, timeout=JITO_HTTP_TIMEOUT_SECONDS)
    resp.raise_for_status()
    payload = resp.json()
    return parse_jito_tip_floor_payload(payload)


def parse_jito_tip_floor_ws(raw: str) -> dict[str, int] | None:
    try:
        payload = json.loads(raw)
    except json.JSONDecodeError:
        logger.warning("jito ws message invalid json")
        return None
    try:
        return parse_jito_tip_floor_payload(payload)
    except ValueError as exc:
        logger.warning("jito ws message invalid error=%s", exc)
        return None


def _parse_force_refresh(payload: dict[str, Any]) -> bool:
    value = payload.get("force_refresh")
    if value is True:
        return True
    if isinstance(value, str):
        return value.strip().lower() == "true"
    return False


class DatafeedApp:
    def __init__(self) -> None:
        self.started_at = time.time()
        self.store = FeedStore()
        self.feeds: dict[str, FeedDefinition] = {}
        self.tasks: list[asyncio.Task] = []

    def register_feed(self, feed: FeedDefinition) -> bool:
        if feed.slug in self.feeds:
            logger.warning("duplicate feed slug=%s", feed.slug)
            return False
        self.feeds[feed.slug] = feed
        return True

    def list_feeds(self) -> list[FeedDefinition]:
        return list(self.feeds.values())

    def get_feed(self, slug: str) -> FeedDefinition | None:
        return self.feeds.get(slug)

    async def start(self) -> None:
        jito_feed = FeedDefinition(
            slug="jito-tip-floor",
            name="Jito tip floor percentiles",
            source="jito-tip-floor",
            ttl_seconds=30,
            value_type=VALUE_TYPE_TIP_FLOOR,
            decimals=0,
            display_unit="uLAM/CU",
            program="feed-mvp",
        )
        self.register_feed(jito_feed)
        self.tasks.append(asyncio.create_task(self._run_jito_feed(jito_feed)))

        urls = load_polymarket_event_urls()
        if not urls:
            logger.info("no polymarket event urls configured")
            return

        markets = await self._load_polymarket_markets(urls)
        if not markets:
            logger.warning("no polymarket markets discovered")
            return

        for market in markets:
            if self.register_feed(market.feed):
                self.tasks.append(asyncio.create_task(self._run_polymarket_market(market)))

    async def stop(self) -> None:
        for task in self.tasks:
            task.cancel()
        if self.tasks:
            await asyncio.gather(*self.tasks, return_exceptions=True)
        self.tasks = []

    async def _run_jito_feed(self, feed: FeedDefinition) -> None:
        while True:
            try:
                async with websockets.connect(
                    JITO_TIP_STREAM_URL,
                    ping_interval=20,
                    ping_timeout=20,
                ) as ws:
                    async for raw in ws:
                        tip_floor = parse_jito_tip_floor_ws(raw)
                        if tip_floor is None:
                            continue
                        await self.store.set(feed.slug, tip_floor["unix_ts"], tip_floor)
            except Exception as exc:
                logger.warning("jito ws error=%s", exc)
            await asyncio.sleep(JITO_WS_RECONNECT_SECONDS)

    async def _load_polymarket_markets(self, urls: list[str]) -> list[PolymarketMarket]:
        markets: list[PolymarketMarket] = []
        for url in urls:
            try:
                event_slug = slug_from_url(url)
            except ValueError as exc:
                logger.warning("invalid polymarket url=%s error=%s", url, exc)
                continue

            try:
                event = await asyncio.to_thread(fetch_event, event_slug)
            except Exception as exc:
                logger.warning("polymarket event fetch failed slug=%s error=%s", event_slug, exc)
                continue

            event_title = event.get("title") or event.get("name") or event_slug
            for market in event.get("markets", []) or []:
                if not isinstance(market, dict) or not _market_is_visible(market):
                    continue
                tokens = normalize_clob_token_ids(market.get("clobTokenIds"))
                if not tokens or len(tokens) != 2:
                    continue

                yes_token, no_token = tokens[0], tokens[1]
                market_id_raw = market.get("id")
                market_id = str(market_id_raw) if market_id_raw is not None else None
                question = market.get("question") or market.get("groupItemTitle") or event_title

                feed_slug = self._build_polymarket_slug(event_slug, market_id, yes_token, no_token)
                mkey = mkey_from_tokens(yes_token, no_token)

                feed = FeedDefinition(
                    slug=feed_slug,
                    name=question,
                    source="polymarket-bbo",
                    ttl_seconds=POLYMARKET_TTL_SECONDS,
                    value_type=VALUE_TYPE_PM32_BBO,
                    decimals=4,
                    display_unit="prob",
                    program="feed-mvp",
                    feed_id_hex=mkey,
                    metadata={
                        "event_slug": event_slug,
                        "event_title": event_title,
                        "market_id": market_id or "",
                        "question": question,
                    },
                )

                markets.append(
                    PolymarketMarket(
                        feed=feed,
                        yes_token=yes_token,
                        no_token=no_token,
                        event_slug=event_slug,
                        market_id=market_id,
                        question=question,
                        mkey=mkey,
                    )
                )

        return markets

    def _build_polymarket_slug(
        self,
        event_slug: str,
        market_id: str | None,
        yes_token: str,
        no_token: str,
    ) -> str:
        if market_id:
            return f"pm-{event_slug}-{market_id}"
        mkey = mkey_from_tokens(yes_token, no_token)
        return f"pm-{event_slug}-{mkey}"

    async def _run_polymarket_market(self, market: PolymarketMarket) -> None:
        url = ws_url_market()
        assets = [market.yes_token, market.no_token]

        while True:
            try:
                states: dict[str, OrderBookState] = {
                    market.yes_token: OrderBookState(bids={}, asks={}),
                    market.no_token: OrderBookState(bids={}, asks={}),
                }
                last_emitted: tuple[float, float, float, float, float, float, float, float] | None = None

                async with websockets.connect(url, ping_interval=None) as ws:
                    await ws.send(
                        json.dumps(
                            {
                                "assets_ids": assets,
                                "type": "market",
                                "custom_feature_enabled": True,
                            }
                        )
                    )
                    ping_task = asyncio.create_task(_ws_ping_loop(ws))

                    try:
                        async for raw in ws:
                            for msg in _ws_iter_messages(raw):
                                event_type = msg.get("event_type")
                                asset_id = msg.get("asset_id")
                                if asset_id not in states:
                                    continue

                                state = states[asset_id]
                                if event_type == "book":
                                    levels = _ws_extract_book_levels(msg)
                                    if levels:
                                        bids, asks = levels
                                        state.apply_snapshot(bids, asks)
                                elif event_type == "price_change":
                                    for pc in msg.get("price_changes") or []:
                                        pc_asset = pc.get("asset_id")
                                        if pc_asset not in states:
                                            continue
                                        states[pc_asset].apply_price_change(
                                            side=str(pc.get("side") or ""),
                                            price=str(pc.get("price") or ""),
                                            size=str(pc.get("size") or "0"),
                                        )
                                else:
                                    continue

                                if not (
                                    states[market.yes_token].initialized
                                    and states[market.no_token].initialized
                                ):
                                    continue

                                yes_book = states[market.yes_token].min_book()
                                no_book = states[market.no_token].min_book()

                                yes_bbo = bbo_from_book(yes_book)
                                no_bbo = bbo_from_book(no_book)

                                current = (
                                    yes_bbo["bid"],
                                    yes_bbo["ask"],
                                    yes_bbo["bid_sz"],
                                    yes_bbo["ask_sz"],
                                    no_bbo["bid"],
                                    no_bbo["ask"],
                                    no_bbo["bid_sz"],
                                    no_bbo["ask_sz"],
                                )
                                if last_emitted is not None and current == last_emitted:
                                    continue

                                payload = {
                                    "event_slug": market.event_slug,
                                    "market_id": market.market_id or "",
                                    "question": market.question,
                                    "yes_token": market.yes_token,
                                    "no_token": market.no_token,
                                    "mkey": market.mkey,
                                    "yes": yes_bbo,
                                    "no": no_bbo,
                                }
                                observed_ts = int(time.time())
                                await self.store.set(market.feed.slug, observed_ts, payload)
                                last_emitted = current
                    finally:
                        ping_task.cancel()
            except Exception as exc:
                logger.warning("polymarket ws error slug=%s error=%s", market.feed.slug, exc)

            await asyncio.sleep(POLYMARKET_RECONNECT_SECONDS)


async def _ws_ping_loop(ws: websockets.WebSocketClientProtocol, every_s: float = 10.0) -> None:
    while True:
        try:
            await ws.send("PING")
        except Exception:
            return
        await asyncio.sleep(every_s)


def serialize_feed(feed: FeedDefinition, state: FeedState | None) -> dict[str, Any]:
    feed_id_hex_value = feed.feed_id_hex or feed_id_hex(feed.slug)
    payload = {
        "slug": feed.slug,
        "name": feed.name,
        "feed_id_hex": feed_id_hex_value,
        "ttl_seconds": feed.ttl_seconds,
        "value_type": feed.value_type,
        "decimals": feed.decimals,
        "display_unit": feed.display_unit,
        "source": feed.source,
        "program": feed.program,
        "state": None,
    }

    if feed.metadata:
        payload["metadata"] = feed.metadata

    if state and state.observed_ts:
        stale_secs = max(0, int(time.time()) - state.observed_ts)
        payload["state"] = {
            "last_ts": state.observed_ts,
            "stale_secs": stale_secs,
            "status": "ok" if stale_secs <= feed.ttl_seconds else "stale",
        }

    return payload


app = FastAPI()
state = DatafeedApp()


@app.on_event("startup")
async def on_startup() -> None:
    await state.start()


@app.on_event("shutdown")
async def on_shutdown() -> None:
    await state.stop()


@app.get("/healthz")
async def healthz() -> dict[str, Any]:
    return {"status": "ok", "uptime_s": int(time.time() - state.started_at)}


@app.get("/feeds")
async def list_feeds() -> dict[str, Any]:
    feeds = [serialize_feed(feed, state.store.get(feed.slug)) for feed in state.list_feeds()]
    return {"feeds": feeds}


@app.get("/feeds/{feed_slug}")
async def get_feed(feed_slug: str) -> dict[str, Any]:
    feed = state.get_feed(feed_slug)
    if feed is None:
        raise HTTPException(status_code=404, detail="unknown feed")
    return {"feed": serialize_feed(feed, state.store.get(feed_slug))}


@app.get("/feeds/{feed_slug}/latest")
async def get_latest(feed_slug: str) -> dict[str, Any]:
    feed = state.get_feed(feed_slug)
    if feed is None:
        raise HTTPException(status_code=404, detail="unknown feed")
    feed_state = state.store.get(feed_slug)
    if feed_state is None or feed_state.data is None or feed_state.observed_ts is None:
        raise HTTPException(status_code=404, detail="no data")
    stale_secs = max(0, int(time.time()) - int(feed_state.observed_ts))
    status = "ok" if stale_secs <= feed.ttl_seconds else "stale"
    return {
        "feed_slug": feed_slug,
        "source": feed.source,
        "observed_ts": feed_state.observed_ts,
        "data": feed_state.data,
        "stale_secs": stale_secs,
        "ttl_seconds": feed.ttl_seconds,
        "status": status,
    }


@app.post("/polymarket/resolve")
async def polymarket_resolve(payload: dict[str, Any] = Body(...)) -> dict[str, Any]:
    url = payload.get("url")
    if not isinstance(url, str) or not url.strip():
        raise HTTPException(status_code=400, detail="missing url")

    force_refresh = _parse_force_refresh(payload)
    try:
        event_slug = slug_from_url(url.strip())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if not force_refresh:
        cached = _cache_get(_RESOLVE_CACHE, event_slug)
        if cached is not None:
            return cached

    try:
        event = await asyncio.to_thread(fetch_event, event_slug)
    except Exception as exc:
        logger.warning("polymarket resolve failed slug=%s error=%s", event_slug, exc)
        raise HTTPException(status_code=502, detail="polymarket event fetch failed") from exc

    event_title = event.get("title") or event.get("name") or event_slug
    markets = []
    for market in event.get("markets", []) or []:
        if not isinstance(market, dict) or not _market_is_visible(market):
            continue
        tokens = normalize_clob_token_ids(market.get("clobTokenIds"))
        if not tokens or len(tokens) != 2:
            continue
        yes_token, no_token = tokens[0], tokens[1]
        question = market.get("question") or market.get("groupItemTitle") or event_title
        market_id_raw = market.get("id")
        market_id = str(market_id_raw) if market_id_raw is not None else ""
        markets.append(
            {
                "event_slug": event_slug,
                "event_title": event_title,
                "market_id": market_id,
                "question": question,
                "yes_token": yes_token,
                "no_token": no_token,
                "mkey": mkey_from_tokens(yes_token, no_token),
            }
        )

    result = {"event_slug": event_slug, "event_title": event_title, "markets": markets}
    if not force_refresh:
        _cache_set(_RESOLVE_CACHE, event_slug, result, POLYMARKET_RESOLVE_CACHE_SECONDS)
    return result


@app.post("/polymarket/snapshot")
async def polymarket_snapshot(payload: dict[str, Any] = Body(...)) -> dict[str, Any]:
    yes_token = payload.get("yes_token")
    no_token = payload.get("no_token")
    if not isinstance(yes_token, str) or not yes_token.strip():
        raise HTTPException(status_code=400, detail="missing yes_token")
    if not isinstance(no_token, str) or not no_token.strip():
        raise HTTPException(status_code=400, detail="missing no_token")

    yes_token = yes_token.strip()
    no_token = no_token.strip()
    force_refresh = _parse_force_refresh(payload)
    cache_key = f"{yes_token}:{no_token}"
    if not force_refresh:
        cached = _cache_get(_SNAPSHOT_CACHE, cache_key)
        if cached is not None:
            return cached

    try:
        snapshot = await build_polymarket_snapshot(yes_token, no_token)
    except Exception as exc:
        logger.warning("polymarket snapshot failed error=%s", exc)
        raise HTTPException(status_code=502, detail="polymarket snapshot failed") from exc

    if not force_refresh:
        _cache_set(_SNAPSHOT_CACHE, cache_key, snapshot, POLYMARKET_SNAPSHOT_CACHE_SECONDS)
    return snapshot
