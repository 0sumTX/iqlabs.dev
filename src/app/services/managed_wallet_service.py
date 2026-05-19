"""
Creates, stores, and interacts with managed, server-side wallets.

These wallets will NEVER leave our server. They are used to get around the requirement of
signing 1,0000s of txs, as a workaround to relying on UI batch-signing.
"""
import base64
import binascii
import os
from functools import lru_cache
from solders.keypair import Keypair
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.daos.managed_wallet_dao import managed_wallet_dao
from app.models.managed_wallet import ManagedWallet
from app.services.rpc_client import rpc_client

class ManagedWalletException(Exception):
    def __init__(self, message: str):
        self.message = message
        super().__init__(message)

MASTER_KEY_SENTINEL = "REPLACE_WITH_BASE64_32_BYTE_KEY"


@lru_cache(maxsize=1)
def _load_master_key() -> bytes:
    raw = (os.environ.get("MANAGED_WALLET_MASTER_KEY") or "").strip()
    if not raw or raw == MASTER_KEY_SENTINEL:
        raise ManagedWalletException("managed wallet master key not configured")

    try:
        key = base64.b64decode(raw, validate=True)
    except binascii.Error as exc:
        raise ManagedWalletException(
            "managed wallet master key must be valid base64"
        ) from exc

    if len(key) != 32:
        raise ManagedWalletException(
            "managed wallet master key must decode to 32 bytes"
        )

    return key


class ManagedWalletService:

    def _encrypt_secret(self, secret: bytes) -> str:
        aesgcm = AESGCM(_load_master_key())
        nonce = os.urandom(12)
        ciphertext = aesgcm.encrypt(nonce, secret, None)
        return base64.b64encode(nonce + ciphertext).decode("ascii")

    def _decrypt_secret(self, encrypted_secret: str) -> bytes:
        raw = base64.b64decode(encrypted_secret)
        nonce = raw[:12]
        ciphertext = raw[12:]
        aesgcm = AESGCM(_load_master_key())
        return aesgcm.decrypt(nonce, ciphertext, None)
    
    def create_for_user(self, user):
        if managed_wallet_dao.exists_for_user(user):
            raise ManagedWalletException("managed wallet already exists")
        keypair = Keypair()
        encrypted_secret = self._encrypt_secret(keypair.to_json().encode("utf-8"))
        return managed_wallet_dao.create(
            user=user,
            pubkey=str(keypair.pubkey()),
            encrypted_secret=encrypted_secret,
        )

    def create_for_user_with_keypair(self, user, keypair: Keypair):
        if managed_wallet_dao.exists_for_user(user):
            raise ManagedWalletException("managed wallet already exists")
        pubkey = str(keypair.pubkey())
        if managed_wallet_dao.exists_by_pubkey(pubkey):
            raise ManagedWalletException("managed wallet already exists for pubkey")
        encrypted_secret = self._encrypt_secret(keypair.to_json().encode("utf-8"))
        return managed_wallet_dao.create(
            user=user,
            pubkey=pubkey,
            encrypted_secret=encrypted_secret,
        )

    def get_for_user(self, user):
        try:
            return managed_wallet_dao.get_by_user(user)
        except ManagedWallet.DoesNotExist:
            raise ManagedWalletException("managed wallet not found")

    def get_keypair_for_user(self, user):
        wallet = self.get_for_user(user)
        try:
            secret_json = self._decrypt_secret(wallet.encrypted_secret).decode("utf-8")
            return Keypair.from_json(secret_json)
        except Exception as e:
            raise ManagedWalletException("invalid managed wallet secret") from e

    def get_balance_for_user(self, user) -> int:
        wallet = self.get_for_user(user)
        return rpc_client.get_balance(wallet.pubkey)

    def load_local_keypair(self, path: str):
        with open(path, "r", encoding="utf-8") as f:
            data = f.read()

        return Keypair.from_json(data)


managed_wallet_service = ManagedWalletService()
