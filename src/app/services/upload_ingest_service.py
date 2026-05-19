"""
Data-processing service that prepares content to be uploaded.

Decodes and chunks data.
"""

import base64
from typing import List

from Crypto.Hash import keccak

CHUNK_SIZE = 675


class UploadIngestException(Exception):

    def __init__(self, message: str):
        self.message = message
        super().__init__(message)


class UploadIngestService:

    def __init__(self):
        pass

    def base64_to_bytes(self, encoded_b64: str) -> bytes:
        try:
            decoded_bytes = base64.b64decode(encoded_b64, validate=True)
        except Exception as e:
            raise UploadIngestException(f"could not decode b64 string: {str(e)}")

        return decoded_bytes

    def _merkle_from_leaves(self, leaves: list[bytes]) -> bytes:
        level = leaves
        while len(level) > 1:

            # check if we don't end with a leaf pair
            if len(level) % 2 == 1:
                level = level + [level[-1]]  # if so, duplicate last to make pairs

            next_level = []
            for i in range(0, len(level), 2):
                k = keccak.new(digest_bits=256)
                k.update(level[i] + level[i + 1])
                next_level.append(k.digest())

            level = next_level

        return level[0]

    def chunk_with_merkle(self, data: bytes) -> tuple[List[bytes], bytes]:
        chunks = []
        leaves = []
        for i in range(0, len(data), CHUNK_SIZE):
            chunk = data[i : i + CHUNK_SIZE]
            chunks.append(chunk)

            k = keccak.new(digest_bits=256)
            k.update(chunk)
            leaves.append(k.digest())

        merkle_root = self._merkle_from_leaves(leaves)
        return chunks, merkle_root


upload_ingest_service = UploadIngestService()
