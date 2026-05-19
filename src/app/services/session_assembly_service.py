"""
Assembles the data chunks of the session.
Creates a file by assembling all the data chunks from a session, to be returned back to the user.
"""

from concurrent.futures import ThreadPoolExecutor, as_completed
import io
import time

from app.services.replay_service import replay_service, ReplayServiceException
from app.services.rpc_client import RpcException, RpcTimeoutException, rpc_client
from core.logging import logger

ZEROBLOCK_TIME_THRESHOLD_SECONDS = 24 * 60 * 60
HELIUS_TIME_THRESHOLD_SECONDS = 7 * 24 * 60 * 60
MAX_WORKERS = 8


class SessionAssemblyException(Exception):

    def __init__(self, message: str):
        self.message = message
        super().__init__(message)



class SessionAssemblyService:

    def __init__(self):
        pass

    def detect_file_extension(self, data: bytes):
        if data.startswith(b"\xff\xd8\xff"):
            return "jpg"
        if data.startswith(b"\x89PNG\r\n\x1a\n"):
            return "png"
        if data.startswith(b"GIF87a") or data.startswith(b"GIF89a"):
            return "gif"
        if data[4:8] == b"ftyp":
            return "mp4"
        # naive text heuristic
        sample = data[:256]
        if b"\x00" not in sample:
            try:
                sample.decode("utf-8")
                return "txt"
            except UnicodeDecodeError:
                pass
        return "bin"

    def assemble_session(self, session_pda):
        replay_file = replay_service.open_replay_file(session_pda)
        if replay_file:
            file, filename, ext = self._build_file_response(session_pda, replay_file)
            return {"file": file, "filename": filename, "ext": ext}

        try:
            block_time = self._get_session_block_time(session_pda)
        except SessionAssemblyException as exc:
            logger.warning(
                "blockTime fetch failed session=%s error=%s; falling back to replay",
                session_pda,
                exc,
            )
            return self._enqueue_and_report_replay(session_pda)
        age_seconds = max(0, int(time.time()) - block_time)
        if age_seconds <= ZEROBLOCK_TIME_THRESHOLD_SECONDS:
            return self._assemble_from_rpc(session_pda, use_secondary_rpc=False)
        if age_seconds <= HELIUS_TIME_THRESHOLD_SECONDS:
            return self._assemble_from_rpc(session_pda, use_secondary_rpc=True)

        return self._enqueue_and_report_replay(session_pda)

    def _build_file_response(self, session_pda: str, file_handle):
        file_handle.seek(0)
        head_bytes = file_handle.read(512)
        ext = self.detect_file_extension(head_bytes)
        filename = f"session_{session_pda[:8]}.{ext}"
        file_handle.seek(0)
        return file_handle, filename, ext

    def _get_session_block_time(self, session_pda: str) -> int:
        try:
            info = rpc_client.get_latest_signature_info(
                session_pda, use_secondary_rpc=False
            )
        except (RpcException, RpcTimeoutException) as exc:
            logger.warning(
                "blockTime fetch failed for primary RPC session=%s error=%s",
                session_pda,
                exc,
            )
            info = None

        block_time = self._parse_block_time(info)
        if block_time is not None:
            return block_time

        try:
            info = rpc_client.get_latest_signature_info(
                session_pda, use_secondary_rpc=True
            )
        except (RpcException, RpcTimeoutException) as exc:
            logger.warning(
                "blockTime fetch failed for secondary RPC session=%s error=%s",
                session_pda,
                exc,
            )
            raise SessionAssemblyException(
                f"blockTime fetch failed for session {session_pda}"
            ) from exc

        block_time = self._parse_block_time(info)
        if block_time is None:
            raise SessionAssemblyException(
                f"No tx signatures found for session {session_pda}"
            )
        return block_time

    def _parse_block_time(self, signature_info: dict | None) -> int | None:
        if not signature_info:
            return None
        block_time = signature_info.get("blockTime")
        if isinstance(block_time, int):
            return block_time
        return None

    def _assemble_from_rpc(self, session_pda: str, use_secondary_rpc: bool):
        session_tx_signatures = rpc_client.get_all_signatures_for_address(
            session_pda, use_secondary_rpc=use_secondary_rpc
        )

        if not session_tx_signatures:
            raise SessionAssemblyException(
                f"No tx signatures found for session {session_pda}"
            )

        data_chunks = []
        with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
            futures = {
                executor.submit(
                    rpc_client.get_data_chunks,
                    tx_signature,
                    use_secondary_rpc=use_secondary_rpc,
                ): tx_signature
                for tx_signature in session_tx_signatures
            }

            for future in as_completed(futures):
                tx_signature = futures[future]
                try:
                    chunk = future.result()
                except Exception as exc:
                    raise SessionAssemblyException(
                        f"chunk fetch failed for {tx_signature}: {exc}"
                    )

                if chunk:
                    data_chunks.append(chunk)

        data_chunks.sort(key=lambda c: c["chunk_index"])

        file = io.BytesIO()
        for chunk in data_chunks:
            file.write(chunk["payload"])

        file, filename, ext = self._build_file_response(session_pda, file)
        return {"file": file, "filename": filename, "ext": ext}

    def _enqueue_and_report_replay(self, session_pda: str):
        status = self._get_replay_status(session_pda)
        if status:
            state = status.get("status")
            if state in ("queued", "running"):
                return self._build_replay_progress(status)
            if state == "completed":
                logger.warning(
                    "replay completed but file missing; requeueing session=%s",
                    session_pda,
                )
            if state == "failed":
                raise SessionAssemblyException(
                    f"replay failed for session {session_pda}"
                )

        try:
            replay_service.enqueue_replay(session_pda)
        except ReplayServiceException as exc:
            raise SessionAssemblyException(str(exc)) from exc

        status = self._get_replay_status(session_pda)
        return self._build_replay_progress(status)

    def _get_replay_status(self, session_pda: str) -> dict | None:
        try:
            return replay_service.get_replay_status(session_pda)
        except ReplayServiceException as exc:
            logger.warning("replay status fetch failed session=%s error=%s", session_pda, exc)
            return None

    def _build_replay_progress(self, status: dict | None) -> dict:
        if not status:
            return {"progress_percent": None, "eta_seconds": None}
        return {
            "progress_percent": status.get("percent"),
            "eta_seconds": status.get("eta_seconds"),
        }


session_assembly_service = SessionAssemblyService()
