from concurrent.futures import ThreadPoolExecutor, as_completed

import logging

from solders.compute_budget import set_compute_unit_limit
from solders.instruction import AccountMeta, Instruction
from solders.transaction import Transaction

from app.services.upload_ingest_service import upload_ingest_service
from app.services.upload_transaction_service import (
    upload_transaction_service,
    UploadTransactionException,
)
from app.services.managed_wallet_service import (
    managed_wallet_service,
    ManagedWalletException,
)
from app.services.managed_upload_registry_service import (
    managed_upload_registry_service,
    ManagedUploadRegistryException,
)
from app.services.rpc_client import rpc_client, RpcException, RpcTimeoutException

logger = logging.getLogger(__name__)

METHOD_TEXT = 1
MAX_WORKERS = 8
INBOX_INIT_COMPUTE_UNITS = 1_000_000


class InboxServiceException(Exception):
    def __init__(self, message: str):
        self.message = message
        super().__init__(message)


class InboxService:
    def _with_compute_budget(
        self, tx: Transaction, payer_pubkey, units: int
    ) -> Transaction:
        message = tx.message
        account_keys = list(message.account_keys)
        header = message.header
        num_signers = header.num_required_signatures
        num_readonly_signed = header.num_readonly_signed_accounts
        num_readonly_unsigned = header.num_readonly_unsigned_accounts

        def is_signer(index: int) -> bool:
            return index < num_signers

        def is_writable(index: int) -> bool:
            if index < num_signers:
                return index < (num_signers - num_readonly_signed)
            unsigned_index = index - num_signers
            num_unsigned = len(account_keys) - num_signers
            return unsigned_index < (num_unsigned - num_readonly_unsigned)

        instructions: list[Instruction] = []
        for compiled in message.instructions:
            program_id = account_keys[compiled.program_id_index]
            accounts = [
                AccountMeta(
                    pubkey=account_keys[account_index],
                    is_signer=is_signer(account_index),
                    is_writable=is_writable(account_index),
                )
                for account_index in compiled.accounts
            ]
            instructions.append(
                Instruction(program_id, bytes(compiled.data), accounts)
            )

        compute_ix = set_compute_unit_limit(units)
        return Transaction.new_with_payer([compute_ix, *instructions], payer_pubkey)

    def list_signatures(self, inbox_pda: str) -> list[str]:
        try:
            return rpc_client.get_all_signatures_for_address(inbox_pda)
        except (RpcException, RpcTimeoutException) as exc:
            raise InboxServiceException(str(exc)) from exc

    def list_message_signatures(self, inbox_pda: str) -> list[str]:
        signatures = self.list_signatures(inbox_pda)
        if not signatures:
            return []

        message_signature_set = set()
        with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
            futures = {
                executor.submit(rpc_client.get_data_chunks, signature): signature
                for signature in signatures
            }
            for future in as_completed(futures):
                signature = futures[future]
                try:
                    chunk = future.result()
                except Exception as exc:
                    raise InboxServiceException(
                        f"failed to fetch message for {signature}: {exc}"
                    )
                if not chunk:
                    continue
                if chunk.get("method") != METHOD_TEXT:
                    continue
                message_signature_set.add(signature)

        return [sig for sig in signatures if sig in message_signature_set]

    def get_inbox_pda(self, user) -> str:
        if user is None:
            raise InboxServiceException("missing user")

        try:
            keypair = managed_wallet_service.get_keypair_for_user(user)
        except ManagedWalletException as exc:
            raise InboxServiceException(exc.message) from exc
        user_pubkey_str = str(keypair.pubkey())
        storage_pda = upload_transaction_service.derive_storage_pda(user_pubkey_str)
        return str(storage_pda)

    def inbox_exists(self, inbox_pda: str) -> bool:
        try:
            return upload_transaction_service.storage_pda_exists(inbox_pda)
        except (RpcException, RpcTimeoutException) as exc:
            raise InboxServiceException(str(exc)) from exc

    def init_inbox(self, user) -> dict:
        if user is None:
            raise InboxServiceException("missing user")

        try:
            keypair = managed_wallet_service.get_keypair_for_user(user)
        except ManagedWalletException as exc:
            raise InboxServiceException(exc.message) from exc
        user_pubkey_str = str(keypair.pubkey())

        storage_pda = upload_transaction_service.derive_storage_pda(user_pubkey_str)
        storage_pda_str = str(storage_pda)

        if self.inbox_exists(storage_pda_str):
            return {
                "created": False,
                "inbox_pda": storage_pda_str,
                "message": f"inbox already initialized: {storage_pda_str}",
            }

        bundle = upload_transaction_service.build_init_storage_txs(user_pubkey_str)
        session_tx = self._with_compute_budget(
            bundle["session_tx"], keypair.pubkey(), INBOX_INIT_COMPUTE_UNITS
        )
        init_storage_tx = self._with_compute_budget(
            bundle["init_storage_tx"], keypair.pubkey(), INBOX_INIT_COMPUTE_UNITS
        )

        try:
            upload_transaction_service.sign_send_and_confirm_tx(
                session_tx,
                keypair,
                accept_criteria=["finalized"],
            )
            upload_transaction_service.sign_send_and_confirm_tx(
                init_storage_tx,
                keypair,
                accept_criteria=["finalized"],
            )
        except (RpcException, RpcTimeoutException, UploadTransactionException) as exc:
            raise InboxServiceException(str(exc)) from exc

        return {
            "created": True,
            "inbox_pda": storage_pda_str,
            "session_pda": str(bundle["session_pda"]),
            "message": f"inbox initialized: {storage_pda_str}",
        }

    def assemble_text(self, session_pda: str) -> dict:
        try:
            session_tx_signatures = rpc_client.get_all_signatures_for_address(session_pda)
        except (RpcException, RpcTimeoutException) as exc:
            raise InboxServiceException(str(exc)) from exc
        if not session_tx_signatures:
            raise InboxServiceException(f"No tx signatures found for session {session_pda}")

        data_chunks = []
        with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
            futures = {
                executor.submit(rpc_client.get_data_chunks, tx_signature): tx_signature
                for tx_signature in session_tx_signatures
            }

            for future in as_completed(futures):
                tx_signature = futures[future]
                try:
                    chunk = future.result()
                except Exception as exc:
                    raise InboxServiceException(
                        f"chunk fetch failed for {tx_signature}: {exc}"
                    )

                if not chunk:
                    continue
                if chunk.get("method") != METHOD_TEXT:
                    continue
                data_chunks.append(chunk)

        if not data_chunks:
            raise InboxServiceException(
                f"No text chunks found for session {session_pda}"
            )

        data_chunks.sort(key=lambda c: c["chunk_index"])

        payload = b"".join(chunk["payload"] for chunk in data_chunks)
        try:
            text = payload.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise InboxServiceException(
                f"failed to decode message text for session {session_pda}: {exc}"
            )

        return {
            "session_pda": session_pda,
            "chunk_count": len(data_chunks),
            "bytes": len(payload),
            "text": text,
        }

    def send_text(self, text: str, user) -> dict:
        if user is None:
            raise InboxServiceException("missing user")

        try:
            keypair = managed_wallet_service.get_keypair_for_user(user)
        except ManagedWalletException as exc:
            raise InboxServiceException(exc.message) from exc
        user_pubkey_str = str(keypair.pubkey())

        payload = text.encode("utf-8")
        chunks, merkle_root = upload_ingest_service.chunk_with_merkle(payload)
        if len(chunks) > 1:
            raise InboxServiceException("message too large for single-tx inbox")

        bundle = upload_transaction_service.build_all_txs(
            user_pubkey_str, chunks, merkle_root, method=METHOD_TEXT
        )

        try:
            upload_transaction_service.sign_send_and_confirm_tx(
                bundle["session_tx"],
                keypair,
                accept_criteria=["finalized"],
            )

            if bundle["init_storage_tx"]:
                upload_transaction_service.sign_send_and_confirm_tx(
                    bundle["init_storage_tx"],
                    keypair,
                    accept_criteria=["finalized"],
                )
        except (RpcException, RpcTimeoutException, UploadTransactionException) as exc:
            raise InboxServiceException(str(exc)) from exc

        chunk_sigs = []
        with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
            futures = {
                executor.submit(rpc_client.sign_and_send_transaction, tx, keypair): idx
                for idx, tx in enumerate(bundle["chunk_txs"])
            }
            for future in as_completed(futures):
                try:
                    chunk_sigs.append(future.result())
                except Exception as exc:
                    raise InboxServiceException(f"chunk upload failed: {exc}")

        tail_idx = min(3, len(chunk_sigs))
        tail_sigs = chunk_sigs[-tail_idx:]
        upload_transaction_service.confirm_signatures(tail_sigs)

        try:
            finalized_tx_sig = upload_transaction_service.sign_send_and_confirm_tx(
                bundle["finalize_tx"], keypair
            )
        except (RpcException, RpcTimeoutException, UploadTransactionException) as exc:
            raise InboxServiceException(str(exc)) from exc

        try:
            managed_upload_registry_service.record_completed_upload(
                user=user,
                session_pubkey=str(bundle["session_pda"]),
                size_bytes=len(payload),
                chunk_count=len(chunks),
                upload_method="inbox",
            )
        except ManagedUploadRegistryException as exc:
            logger.warning(f"managed upload registry write failed: {exc.message}")
        except Exception as exc:
            logger.exception(f"managed upload registry write failed: {exc}")

        session_id = bundle["session_id"]
        if isinstance(session_id, (bytes, bytearray)):
            session_id = session_id.hex()

        return {
            "session_id": session_id,
            "finalized_tx_sig": finalized_tx_sig,
            "session_pda": str(bundle["session_pda"]),
            "owner": user_pubkey_str,
        }

    def get_message_from_signature(self, tx_signature: str) -> dict:
        try:
            chunk = rpc_client.get_data_chunks(tx_signature)
        except Exception as exc:
            raise InboxServiceException(f"failed to fetch message: {exc}")
        if not chunk:
            raise InboxServiceException("message not found for signature")

        if chunk.get("method") != METHOD_TEXT:
            raise InboxServiceException("message is not text")

        payload = chunk.get("payload") or b""
        try:
            text = payload.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise InboxServiceException(f"failed to decode message text: {exc}")

        return {
            "signature": tx_signature,
            "bytes": len(payload),
            "text": text,
        }


inbox_service = InboxService()
