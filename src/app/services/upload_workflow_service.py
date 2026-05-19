from concurrent.futures import ThreadPoolExecutor, as_completed
from app.services.upload_ingest_service import upload_ingest_service
from app.services.upload_transaction_service import upload_transaction_service
from app.services.managed_wallet_service import managed_wallet_service
from app.services.managed_upload_registry_service import (
    managed_upload_registry_service,
    ManagedUploadRegistryException,
)
from app.services.rpc_client import rpc_client
from core.logging import logger

# Concurrency settings (for chunk tx upload)
MAX_WORKERS = 8


class UploadWorkflowException(Exception):
    def __init__(self, message: str):
        self.message = message
        super().__init__(message)


class UploadWorkflowService:
    def __init__(self):
        pass

    def inscribe_file_to_solana(self, file_b64_str: str, user):
        """One big function to orchestrate inscription

        This function will call the services required to take a base64-encoded string and
        inscribe it onto the Solana blockchain. Below is a breakdown of the process:

        1. Load in user's managed wallet
        2. Decode b64 file (string) into bytes
        3. Process the bytes into manageable chunks, produce a merkle root to verify file integrity
        4. Create all the transactions required to interact with the smart contract
        5. Sign & send all transactions on user's behalf
        """

        if user is None:
            raise UploadWorkflowException("missing user")

        # load in user's managed wallet
        keypair = managed_wallet_service.get_keypair_for_user(user)

        user_pubkey_str = str(keypair.pubkey())

        # decode b64 file (string) into bytes
        file_bytes = upload_ingest_service.base64_to_bytes(file_b64_str)

        # process bytes into chunks, create merkle root
        chunks, merkle_root = upload_ingest_service.chunk_with_merkle(file_bytes)

        # create required txs
        bundle = upload_transaction_service.build_all_txs(
            user_pubkey_str, chunks, merkle_root
        )
        session_pubkey = str(bundle["session_pda"])
        size_bytes = len(file_bytes)
        chunk_count = len(chunks)

        try:
            managed_upload_registry_service.record_started_upload(
                user=user,
                session_pubkey=session_pubkey,
                upload_method="managed",
            )
        except ManagedUploadRegistryException as exc:
            logger.warning(f"managed upload registry write failed: {exc.message}")
        except Exception as exc:
            logger.exception(f"managed upload registry write failed: {exc}")

        try:
            # send the txs in proper order
            upload_transaction_service.sign_send_and_confirm_tx(
                bundle["session_tx"],
                keypair,
                accept_criteria=["finalized"],
            )

            # check if we need storage pda - send init_storage_tx if it doesn't exist
            if bundle["init_storage_tx"]:
                upload_transaction_service.sign_send_and_confirm_tx(
                    bundle["init_storage_tx"],
                    keypair,
                    accept_criteria=["finalized"],
                )

            logger.info(
                "session bundle "
                f"session_id={bundle['session_id']} "
                f"session_pda={bundle['session_pda']} "
                f"storage_pda={bundle['storage_pda']} "
                f"init_storage_tx={'yes' if bundle['init_storage_tx'] else 'no'}"
            )
            # do the chunk txs concurrently
            chunk_sigs = []
            logger.info(
                f"sending {len(bundle['chunk_txs'])} chunk txs for session {bundle['session_id']}"
            )

            with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
                futures = {
                    executor.submit(rpc_client.sign_and_send_transaction, tx, keypair): idx
                    for idx, tx in enumerate(bundle["chunk_txs"])
                }
                for future in as_completed(futures):
                    chunk_idx = futures[future]
                    try:
                        chunk_sigs.append(future.result())
                    except Exception as e:
                        raise UploadWorkflowException(
                            f"chunk upload failed for chunk_tx[{chunk_idx}]: {e}"
                        )

            # grab the tail chunk txs to check if we can send the final tx
            tail_idx = min(3, len(chunk_sigs))
            tail_sigs = chunk_sigs[-tail_idx:]
            upload_transaction_service.confirm_signatures(tail_sigs)

            finalized_tx_sig = upload_transaction_service.sign_send_and_confirm_tx(
                bundle["finalize_tx"], keypair
            )
        except Exception as exc:
            try:
                managed_upload_registry_service.record_failed_upload(
                    user=user,
                    session_pubkey=session_pubkey,
                    size_bytes=size_bytes,
                    chunk_count=chunk_count,
                    upload_method="managed",
                )
            except ManagedUploadRegistryException as registry_exc:
                logger.warning(
                    f"managed upload registry write failed: {registry_exc.message}"
                )
            except Exception as registry_exc:
                logger.exception(
                    f"managed upload registry write failed: {registry_exc}"
                )
            raise

        try:
            managed_upload_registry_service.record_completed_upload(
                user=user,
                session_pubkey=session_pubkey,
                size_bytes=size_bytes,
                chunk_count=chunk_count,
                upload_method="managed",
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


upload_workflow_service = UploadWorkflowService()
