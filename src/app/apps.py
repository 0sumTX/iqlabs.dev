import os
import pprint

from django.apps import AppConfig

from core.logging import logger

from app.config import config

SENSITIVE_CONFIG_MARKERS = ("KEY", "SECRET", "KEYPAIR")
OMIT_CONFIG_KEYS = {
    "ACCESS_TOKEN_TTL_SECONDS",
    "JWT_ALG",
    "RECEIPT_FEEDS",
    "REFRESH_TOKEN_TTL_DAYS",
}


class AppConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "app"

    def ready(self):
        config_values = {
            name: getattr(config, name)
            for name in dir(config)
            if name.isupper()
        }
        safe_values = {}
        for name, value in config_values.items():
            if name in OMIT_CONFIG_KEYS:
                continue
            if any(marker in name for marker in SENSITIVE_CONFIG_MARKERS):
                continue
            safe_values[name] = value
        pretty_config = pprint.pformat(safe_values, sort_dicts=True)
        logger.info("config:\n%s", pretty_config)
