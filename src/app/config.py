import hashlib
import os

from dotenv import load_dotenv

load_dotenv()


def _feed_id_hex(slug: str) -> str:
    return hashlib.sha256(slug.encode("utf-8")).hexdigest()


class Config:
    """Class to hold all configuration variables.

    The instance of this class is defined here and reused across `app/`.
    """

    PRIMARY_RPC_URL = os.environ["PRIMARY_RPC_URL"]
    SECONDARY_RPC_URL = os.environ["SECONDARY_RPC_URL"]
    PROGRAM_ID = os.environ["PROGRAM_ID"]
    JUPITER_API_KEY = os.environ.get("JUPITER_API_KEY")
    FEED_PROGRAM_ID = os.environ.get("FEED_PROGRAM_ID")
    FEED_MVP_TREASURY_PUBKEY = os.environ.get("FEED_MVP_TREASURY_PUBKEY")
    DATAFEED_URL = os.environ.get("DATAFEED_URL")
    REPLAY_SERVICE_URL = os.environ.get("REPLAY_SERVICE_URL")
    REPLAY_CACHE_TTL_SECONDS = int(os.environ.get("REPLAY_CACHE_TTL_SECONDS", "600"))
    ACCESS_TOKEN_TTL_SECONDS = 3600
    REFRESH_TOKEN_TTL_DAYS = 30
    JWT_SECRET = os.environ.get("JWT_SECRET", "dev-insecure-jwt-secret-change-me")
    JWT_ALG = "HS256"
    RECEIPT_FEEDS = {
        "jito-tip-floor": {
            "slug": "jito-tip-floor",
            "name": "Jito tip floor percentiles",
            "feed_id_hex": _feed_id_hex("jito-tip-floor"),
            "ttl_seconds": 30,
            "value_type": 2,
            "decimals": 0,
            "display_unit": "uLAM/CU",
            "source": "jito-tip-floor",
            "program": "feed-mvp",
        },
    }

config = Config()
