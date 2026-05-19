import time
from typing import List
import uuid
import base64
import logging

from solders.pubkey import Pubkey
from solders.keypair import Keypair
from solders.instruction import Instruction, AccountMeta
from solders.transaction import Transaction

from app.services.rpc_client import rpc_client
from app.config import config

logger = logging.getLogger(__name__)

# accounts and pda seeds
STORAGE_PDA_SEED = b"hybrid_storage"
SESSION_PDA_SEED = b"hybrid_session"
SYSTEM_PROGRAM = Pubkey.from_string("11111111111111111111111111111111")
PROGRAM_PUBKEY = Pubkey.from_string(config.PROGRAM_ID)

# payload method flags
METHOD_TEXT = 0
METHOD_BINARY = 1

# settings to tell the smart contract what to do
OPCODE_SESSION_CREATE = 2
OPCODE_STORAGE_CREATE = 3
OPCODE_POST_CHUNK = 4
OPCODE_FINALIZE = 5

# RPC settings
BLOCKHASH_TTL = 30.0
CONFIRM_POLL_INTERVAL = 0.5


class UploadTransactionException(Exception):
    def __init__(self, message: str):
        self.message = message
        super().__init__(message)


class UploadTransactionService:
    def __init__(self):
        pass

    def _derive_storage_pda(self, user_pubkey: Pubkey):
        storage_pda, _ = Pubkey.find_program_address(
            [STORAGE_PDA_SEED, bytes(user_pubkey)], PROGRAM_PUBKEY
        )
        return storage_pda

    def _derive_session_pda(self, user_pubkey: Pubkey, session_id: bytes):
        session_pda, _ = Pubkey.find_program_address(
            [SESSION_PDA_SEED, bytes(user_pubkey), session_id], PROGRAM_PUBKEY
        )
        return session_pda

    def _check_if_storage_pda_exists(self, pda: str):
        result = rpc_client.get_account_info(pda)
        if result.get("value") is None:
            return False
        return True

    def derive_storage_pda(self, user_pubkey_str: str) -> Pubkey:
        user_pubkey = Pubkey.from_string(user_pubkey_str)
        return self._derive_storage_pda(user_pubkey)

    def storage_pda_exists(self, pda: str) -> bool:
        return self._check_if_storage_pda_exists(pda)

    def build_init_storage_txs(self, user_pubkey_str: str):
        user_pubkey = Pubkey.from_string(user_pubkey_str)
        session_id = uuid.uuid4().bytes
        session_pda = self._derive_session_pda(user_pubkey, session_id)
        storage_pda = self._derive_storage_pda(user_pubkey)

        session_tx = self._build_create_session_tx(user_pubkey, session_pda, session_id)
        init_storage_tx = self._build_init_storage_pda(
            user_pubkey, session_pda, storage_pda, session_id
        )

        return {
            "session_tx": session_tx,
            "init_storage_tx": init_storage_tx,
            "session_pda": session_pda,
            "storage_pda": storage_pda,
            "session_id": session_id,
        }

    def _build_create_session_tx(
        self, user_pubkey: Pubkey, session_pda: Pubkey, session_id: bytes
    ):

        data = bytes([OPCODE_SESSION_CREATE]) + session_id
        ix = Instruction(
            program_id=PROGRAM_PUBKEY,
            accounts=[
                # set user as payer/authority
                AccountMeta(pubkey=user_pubkey, is_signer=True, is_writable=True),
                # set the session pda as the account we'll be writing to
                AccountMeta(pubkey=session_pda, is_signer=False, is_writable=True),
                # set the system program to allow us to create/allocate pda
                AccountMeta(pubkey=SYSTEM_PROGRAM, is_signer=False, is_writable=False),
            ],
            data=data,
        )
        return Transaction.new_with_payer([ix], user_pubkey)

    def _build_init_storage_pda(
        self,
        user_pubkey: Pubkey,
        session_pda: Pubkey,
        storage_pda: Pubkey,
        session_id: bytes,
    ):
        data = bytes([OPCODE_STORAGE_CREATE]) + session_id
        ix = Instruction(
            program_id=PROGRAM_PUBKEY,
            accounts=[
                AccountMeta(pubkey=user_pubkey, is_signer=True, is_writable=True),
                AccountMeta(pubkey=session_pda, is_signer=False, is_writable=True),
                AccountMeta(pubkey=storage_pda, is_signer=False, is_writable=True),
                AccountMeta(pubkey=SYSTEM_PROGRAM, is_signer=False, is_writable=False),
            ],
            data=data,
        )
        return Transaction.new_with_payer([ix], user_pubkey)

    def _build_post_chunk_tx(
        self,
        user_pubkey: Pubkey,
        session_pda: Pubkey,
        storage_pda: Pubkey,
        session_id: bytes,
        chunk_index: int,
        chunk: bytes,
        method: int,
    ):
        data = (
            bytes([OPCODE_POST_CHUNK])
            + session_id
            + chunk_index.to_bytes(4, "little")
            + bytes([method])
            + chunk
        )
        ix = Instruction(
            program_id=PROGRAM_PUBKEY,
            accounts=[
                AccountMeta(pubkey=user_pubkey, is_signer=True, is_writable=False),
                AccountMeta(pubkey=session_pda, is_signer=False, is_writable=False),
                AccountMeta(pubkey=storage_pda, is_signer=False, is_writable=True),
            ],
            data=data,
        )
        return Transaction.new_with_payer([ix], user_pubkey)

    def _build_finalize_tx(
        self,
        user_pubkey: Pubkey,
        session_pda: Pubkey,
        session_id: bytes,
        total_chunks: int,
        merkle_root: bytes,
    ):
        data = (
            bytes([OPCODE_FINALIZE])
            + session_id
            + total_chunks.to_bytes(4, "little")
            + merkle_root
        )
        ix = Instruction(
            program_id=PROGRAM_PUBKEY,
            accounts=[
                AccountMeta(pubkey=user_pubkey, is_signer=True, is_writable=False),
                AccountMeta(pubkey=session_pda, is_signer=False, is_writable=True),
            ],
            data=data,
        )
        return Transaction.new_with_payer([ix], user_pubkey)

    def build_all_txs(
        self,
        user_pubkey_str: str,
        chunks: List[bytes],
        merkle_root: bytes,
        method: int = METHOD_BINARY,
    ):
        user_pubkey = Pubkey.from_string(user_pubkey_str)
        session_id = uuid.uuid4().bytes
        session_pda = self._derive_session_pda(user_pubkey, session_id)
        storage_pda = self._derive_storage_pda(user_pubkey)

        chunk_txs = []

        # First tx - creating the session pda
        session_tx = self._build_create_session_tx(user_pubkey, session_pda, session_id)

        # Second tx - (optional) creating the storage pda if it doesn't exist
        init_storage_tx = None
        if self._check_if_storage_pda_exists(str(storage_pda)) is False:
            init_storage_tx = self._build_init_storage_pda(
                user_pubkey, session_pda, storage_pda, session_id
            )

        # Third tx - file chunk transactions
        for i in range(0, len(chunks)):
            chunk_txs.append(
                self._build_post_chunk_tx(
                    user_pubkey,
                    session_pda,
                    storage_pda,
                    session_id,
                    chunk_index=i,
                    chunk=chunks[i],
                    method=method,
                )
            )

        # Fourth tx - finalize transaction (merkle root)
        finalize_tx = self._build_finalize_tx(
            user_pubkey,
            session_pda,
            session_id,
            total_chunks=len(chunks),
            merkle_root=merkle_root,
        )

        return {
            "session_tx": session_tx,
            "init_storage_tx": init_storage_tx,
            "chunk_txs": chunk_txs,
            "finalize_tx": finalize_tx,
            "session_pda": session_pda,
            "storage_pda": storage_pda,
            "session_id": session_id,
        }

    def confirm_signatures(
        self,
        tx_signatures: list[str],
        accept_criteria: list[str] | None = None,
    ):
        timeout_limit = time.time() + 30.0
        if accept_criteria is None:
            accept_criteria = ["confirmed", "finalized"]

        while time.time() < timeout_limit:
            status = rpc_client.get_signature_statuses([tx_signatures])
            if status is None:
                time.sleep(CONFIRM_POLL_INTERVAL)
                continue
            elif status == "error":
                raise UploadTransactionException(
                    f"tx failed to confirm: {tx_signatures}"
                )
            elif status in accept_criteria:
                return
            else:
                time.sleep(CONFIRM_POLL_INTERVAL)

        raise UploadTransactionException(
            f"tx failed to confirm in {BLOCKHASH_TTL}s: {tx_signatures}"
        )

    def sign_send_and_confirm_tx(
        self,
        unsigned_tx: Transaction,
        keypair: Keypair,
        accept_criteria: list[str] | None = None,
    ):
        signature = rpc_client.sign_and_send_transaction(unsigned_tx, keypair)
        if unsigned_tx is None:
            logger.warning(
                "empty unsigned transaction signature=%s tx=%s",
                signature,
                unsigned_tx,
            )
        self.confirm_signatures([signature], accept_criteria=accept_criteria)
        return signature


upload_transaction_service = UploadTransactionService()
