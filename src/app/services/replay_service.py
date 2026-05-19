import os
import time
import requests

from app.config import config
from app.services.upload_ingest_service import upload_ingest_service
from core.logging import logger

REPLAY_TIMEOUT_SECONDS = 3
REPLAY_STORAGE_DIR = "/tmp/iqlabs-replay"
REPLAY_CACHE_TTL_SECONDS = config.REPLAY_CACHE_TTL_SECONDS


class ReplayServiceException(Exception):
    def __init__(self, message: str):
        self.message = message
        super().__init__(message)


class ReplayService:
    def _replay_base_url(self) -> str:
        raw = config.REPLAY_SERVICE_URL
        if not raw:
            raise ReplayServiceException("replay service not configured")
        return raw.rstrip("/")

    def _post_replay_json(self, path: str, payload: dict | None = None) -> dict:
        url = f"{self._replay_base_url()}{path}"
        try:
            resp = requests.post(
                url, json=payload or {}, timeout=REPLAY_TIMEOUT_SECONDS
            )
            resp.raise_for_status()
            data = resp.json()
        except requests.RequestException as exc:
            raise ReplayServiceException(f"replay request failed: {exc}") from exc
        except ValueError as exc:
            raise ReplayServiceException("replay response invalid shape") from exc

        if not isinstance(data, dict):
            raise ReplayServiceException("replay response invalid shape")
        return data

    def _get_replay_json(self, path: str) -> dict | None:
        url = f"{self._replay_base_url()}{path}"
        try:
            resp = requests.get(url, timeout=REPLAY_TIMEOUT_SECONDS)
            if resp.status_code == 404:
                return None
            resp.raise_for_status()
            data = resp.json()
        except requests.RequestException as exc:
            raise ReplayServiceException(f"replay request failed: {exc}") from exc
        except ValueError as exc:
            raise ReplayServiceException("replay response invalid shape") from exc

        if not isinstance(data, dict):
            raise ReplayServiceException("replay response invalid shape")
        return data

    def enqueue_replay(self, session_pubkey: str) -> dict:
        return self._post_replay_json("/replay", {"session_pubkey": session_pubkey})

    def get_replay_status(self, session_pubkey: str) -> dict | None:
        return self._get_replay_json(f"/replay/status/{session_pubkey}")

    def ingest_payload(self, session_pubkey: str, payload_base64: str) -> int:
        payload = upload_ingest_service.base64_to_bytes(payload_base64)
        self._write_payload(session_pubkey, payload)
        return len(payload)

    def open_replay_file(self, session_pubkey: str):
        path = self._replay_path(session_pubkey)
        self._prune_storage()
        if self._is_expired(path):
            self._remove_file(path)
            return None
        try:
            handle = open(path, "rb")
        except FileNotFoundError:
            return None

        return handle

    def _replay_path(self, session_pubkey: str) -> str:
        return os.path.join(REPLAY_STORAGE_DIR, f"{session_pubkey}.bin")

    def _write_payload(self, session_pubkey: str, payload: bytes):
        os.makedirs(REPLAY_STORAGE_DIR, exist_ok=True)
        path = self._replay_path(session_pubkey)
        tmp_path = f"{path}.tmp"
        try:
            with open(tmp_path, "wb") as handle:
                handle.write(payload)
            os.replace(tmp_path, path)
            self._prune_storage()
        except OSError as exc:
            logger.error("replay payload write failed session=%s error=%s", session_pubkey, exc)
            try:
                os.remove(tmp_path)
            except OSError:
                pass
            raise ReplayServiceException("failed to store replay payload") from exc

    def _is_expired(self, path: str) -> bool:
        if REPLAY_CACHE_TTL_SECONDS <= 0:
            return False
        try:
            mtime = os.path.getmtime(path)
        except FileNotFoundError:
            return True
        return (time.time() - mtime) > REPLAY_CACHE_TTL_SECONDS

    def _remove_file(self, path: str) -> None:
        try:
            os.remove(path)
        except FileNotFoundError:
            return
        except OSError:
            logger.warning("replay cleanup failed path=%s", path)

    def _prune_storage(self) -> None:
        if REPLAY_CACHE_TTL_SECONDS <= 0:
            return
        try:
            entries = os.listdir(REPLAY_STORAGE_DIR)
        except FileNotFoundError:
            return
        now = time.time()
        for name in entries:
            if not name.endswith(".bin"):
                continue
            path = os.path.join(REPLAY_STORAGE_DIR, name)
            try:
                mtime = os.path.getmtime(path)
            except FileNotFoundError:
                continue
            if now - mtime > REPLAY_CACHE_TTL_SECONDS:
                self._remove_file(path)


replay_service = ReplayService()
