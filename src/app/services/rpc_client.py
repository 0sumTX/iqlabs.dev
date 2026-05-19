"""
Rpc service that connects us to the blockchain.

This is an integral part of our platform and is required for most operations.
"""

import requests
import base58
import base64
import struct
from solders.transaction import Transaction
from solders.keypair import Keypair
from solders.hash import Hash

from app.config import config
from core.logging import logger

SIGNATURE_PAGE_SIZE = 1000


class RpcTimeoutException(Exception):
    """Raised when an RPC timeout occurrs"""

    def __init__(self, message: str):
        self.message = message
        super().__init__(message)


class RpcException(Exception):
    """Raised when a non-timeout RPC error occurrs"""

    def __init__(self, message: str):
        self.message = message
        super().__init__(message)


class RpcClient:

    def __init__(self):
        self.primary_rpc_url = config.PRIMARY_RPC_URL
        self.secondary_rpc_url = config.SECONDARY_RPC_URL
        self.timeout = 3
        self.headers = {
            "Content-Type": "application/json",
        }

    def _send_request(
        self, method: str, params: list[any] = None, use_secondary_rpc=False
    ):
        """POST request to rpc.

        Parse response, raise for error.

        method: rpc method
        params: method params

        return: json response
        """
        payload = {"jsonrpc": "2.0", "id": 1, "method": None, "params": []}
        payload["method"] = method
        payload["params"] = params or []

        rpc_url = (
            self.primary_rpc_url if not use_secondary_rpc else self.secondary_rpc_url
        )

        try:
            logger.debug(
                "rpc request method=%s url=%s params=%s",
                method,
                rpc_url,
                payload["params"],
            )
            resp = requests.post(
                rpc_url, json=payload, headers=self.headers, timeout=self.timeout
            )
            resp.raise_for_status()

            res = resp.json()
            if "error" in res:
                raise RpcException(f"RPC error calling {method}: {res['error']}")
            logger.debug("rpc response method=%s body=%s", method, res)

            result = res.get("result", {})

            return result

        except (requests.exceptions.Timeout, requests.exceptions.ConnectTimeout):
            raise RpcTimeoutException(
                f"RPC timeout calling {method} (timeout={self.timeout})"
            )

        except requests.exceptions.RequestException as e:
            raise RpcException(f"RPC error occurred (calling {method}): {str(e)}")

    def sign_transaction(self, tx: Transaction, keypair: Keypair):
        blockhash = Hash.from_string(self.get_latest_blockhash())
        tx.sign([keypair], blockhash)
        return tx

    def send_transaction(self, transaction_b64: str):
        result = self._send_request(
            "sendTransaction", [transaction_b64, {"encoding": "base64"}]
        )
        return result

    def sign_and_send_transaction(self, unsigned_tx: Transaction, keypair: Keypair):
        signed_tx = self.sign_transaction(unsigned_tx, keypair)
        tx_b64 = base64.b64encode(bytes(signed_tx)).decode("utf-8")
        signature = self.send_transaction(tx_b64)
        return signature

    def get_latest_blockhash(self):
        resp = self._send_request("getLatestBlockhash")
        return resp["value"]["blockhash"]

    def get_minimum_balance_for_rent_exemption(self, data_len: int) -> int:
        if data_len < 0:
            raise RpcException("invalid data length for rent exemption")
        resp = self._send_request("getMinimumBalanceForRentExemption", [data_len])
        try:
            return int(resp)
        except (TypeError, ValueError) as exc:
            raise RpcException("invalid rent exemption response") from exc

    def get_health(self) -> dict:
        """Sanity check to see if rpc is online.

        Uses getLatestBlockhash and returns the latest blockhash when available.
        """

        try:
            blockhash = self.get_latest_blockhash()
        except (RpcException, RpcTimeoutException) as exc:
            logger.warning(str(exc))
            return {"ok": False, "blockhash": None}

        return {"ok": True, "blockhash": blockhash}

    def get_signature_statuses(self, tx_signatures: list[str]):
        resp = self._send_request("getSignatureStatuses", params=tx_signatures)
        logger.debug("rpc signature statuses response=%s", resp)
        result = resp.get("value")[0]

        if result is None:
            return None
        if result["err"] is not None:
            return "error"

        return result["confirmationStatus"]

    def get_account_info(self, pda: str):
        resp = self._send_request(
            "getAccountInfo",
            [pda, {"encoding": "base64", "dataSlice": {"offset": 0, "length": 0}}],
        )
        return resp

    def get_account_info_full(self, pda: str):
        resp = self._send_request(
            "getAccountInfo",
            [pda, {"encoding": "base64"}],
        )
        return resp

    def get_balance(self, pubkey: str) -> int:
        resp = self._send_request("getBalance", [pubkey])
        value = resp.get("value")
        if value is None:
            raise RpcException("invalid balance response")
        return value

    def _get_signatures_for_address(
        self,
        pda: str,
        before_tx: str = None,
        use_secondary_rpc: bool = True,
    ):

        params = [pda]
        if before_tx:
            params.append({"before": before_tx})

        logger.debug("rpc signatures for address params=%s", params)
        resp = self._send_request(
            "getSignaturesForAddress", params, use_secondary_rpc=use_secondary_rpc
        )
        return resp

    def get_transaction(self, signature: str, use_secondary_rpc: bool = True):
        resp = self._send_request(
            "getTransaction", [signature], use_secondary_rpc=use_secondary_rpc
        )
        return resp

    def _fetch_page_get_all_signatures(
        self, pda, last_signature: str, use_secondary_rpc: bool
    ):

        resp = self._get_signatures_for_address(
            pda, before_tx=last_signature, use_secondary_rpc=use_secondary_rpc
        )

        if not resp:
            return []

        if resp[0]["signature"] == last_signature:
            resp = resp[1:]

        return [tx["signature"] for tx in resp]

    def get_latest_signature_info(self, pda: str, use_secondary_rpc: bool = False):
        params = [pda, {"limit": 1}]
        resp = self._send_request(
            "getSignaturesForAddress", params, use_secondary_rpc=use_secondary_rpc
        )
        if not isinstance(resp, list):
            raise RpcException("invalid signatures response")
        if not resp:
            return None
        return resp[0]

    def get_all_signatures_for_address(self, pda: str, use_secondary_rpc: bool = True):

        resp = self._get_signatures_for_address(pda, use_secondary_rpc=use_secondary_rpc)

        # parse signatures from data (list)
        signatures = []
        for tx in resp:
            tx_signature = tx["signature"]
            signatures.append(tx_signature)

        # check if we need to paginate + get the rest of the data
        if len(signatures) == SIGNATURE_PAGE_SIZE:

            while True:

                # get the last signature as an index to get the next page
                last_signature = signatures[-1]

                # get the next page
                paged_signatures = self._fetch_page_get_all_signatures(
                    pda, last_signature, use_secondary_rpc=use_secondary_rpc
                )

                # if page is empty, we've fetched all the signatures
                if paged_signatures == []:
                    break

                # add paged signatures to list of all signatures
                signatures.extend(paged_signatures)

                # edge case: prevent infinite loop if we did not progress in our page
                if signatures[-1] == last_signature:
                    break

        logger.debug("rpc signatures count=%s", len(signatures))
        return signatures

    def get_data_chunks(self, tx_signature, use_secondary_rpc: bool = True):

        resp = self.get_transaction(tx_signature, use_secondary_rpc=use_secondary_rpc)
        tx_data = resp.get("transaction")

        if not tx_data:
            raise RpcException("fetched blank transaction")

        instruction_data = tx_data["message"]["instructions"][0]["data"]
        decoded_ix_data = base58.b58decode(instruction_data)

        discriminator = decoded_ix_data[0]
        if discriminator != 0x04:
            return None

        # parse the tx instruction
        session = decoded_ix_data[1:17].hex()
        chunk_index = struct.unpack("<I", decoded_ix_data[17:21])[0]
        method = decoded_ix_data[21]
        payload = decoded_ix_data[22:]

        logger.debug(
            "rpc chunk parse discriminator=%s session=%s chunk_index=%s method=%s payload_prefix=%s",
            discriminator,
            session,
            chunk_index,
            method,
            payload[0:4],
        )

        return {
            "discriminator": discriminator,
            "session": session,
            "chunk_index": chunk_index,
            "method": method,
            "payload": payload,
        }


rpc_client = RpcClient()
