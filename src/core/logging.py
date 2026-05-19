import logging
import logging.handlers
import os
from pathlib import Path


class ExactLevelFilter(logging.Filter):
    def __init__(self, level: str | int):
        super().__init__()
        self.level = logging._checkLevel(level)

    def filter(self, record: logging.LogRecord) -> bool:
        return record.levelno == self.level


class MinLevelFilter(logging.Filter):
    def __init__(self, level: str | int):
        super().__init__()
        self.level = logging._checkLevel(level)

    def filter(self, record: logging.LogRecord) -> bool:
        return record.levelno >= self.level


LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO").upper()
LOG_DIR = os.getenv("LOG_DIR")
if not LOG_DIR:
    LOG_DIR = "/app/logs" if os.path.isdir("/app") else os.path.join(os.getcwd(), "logs")

log_dir_path = Path(LOG_DIR)
try:
    log_dir_path.mkdir(parents=True, exist_ok=True)
    enable_file_logs = True
except OSError:
    enable_file_logs = False

formatters = {
    "simple": {
        "format": "[%(asctime)s] %(message)s",
        "datefmt": "%d/%b/%Y %H:%M:%S",
    },
    "detailed": {
        "format": "[%(asctime)s] %(levelname)s %(name)s %(message)s",
        "datefmt": "%d/%b/%Y %H:%M:%S",
    },
}

handlers = {
    "console": {
        "class": "logging.StreamHandler",
        "formatter": "simple",
    },
}

filters = {}
if enable_file_logs:
    filters = {
        "debug_only": {"()": "core.logging.ExactLevelFilter", "level": "DEBUG"},
        "info_only": {"()": "core.logging.ExactLevelFilter", "level": "INFO"},
        "warning_only": {"()": "core.logging.ExactLevelFilter", "level": "WARNING"},
        "error_and_up": {"()": "core.logging.MinLevelFilter", "level": "ERROR"},
    }

    handlers.update(
        {
            "debug_file": {
                "class": "logging.handlers.WatchedFileHandler",
                "formatter": "detailed",
                "level": "DEBUG",
                "filters": ["debug_only"],
                "filename": str(log_dir_path / "debug.log"),
            },
            "info_file": {
                "class": "logging.handlers.WatchedFileHandler",
                "formatter": "detailed",
                "level": "INFO",
                "filters": ["info_only"],
                "filename": str(log_dir_path / "info.log"),
            },
            "warning_file": {
                "class": "logging.handlers.WatchedFileHandler",
                "formatter": "detailed",
                "level": "WARNING",
                "filters": ["warning_only"],
                "filename": str(log_dir_path / "warning.log"),
            },
            "error_file": {
                "class": "logging.handlers.WatchedFileHandler",
                "formatter": "detailed",
                "level": "ERROR",
                "filters": ["error_and_up"],
                "filename": str(log_dir_path / "error.log"),
            },
        }
    )

root_handlers = list(handlers.keys())

LOG_CONFIG = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": formatters,
    "filters": filters,
    "handlers": handlers,
    "root": {"handlers": root_handlers, "level": LOG_LEVEL},
    "loggers": {
        "audit_logs": {
            "level": "INFO",
            "propagate": True,
        },
        "django.request": {
            "level": "ERROR",
            "propagate": True,
        },
        "django.server": {
            "level": "ERROR",
            "propagate": True,
        },
    },
}

audit_logger = logging.getLogger("audit_logs")
logger = audit_logger
