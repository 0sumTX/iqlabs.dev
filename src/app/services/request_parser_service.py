"""Parses http requests into usable entities.

Proccesses the requests we receive from the client. Throws exception
on parsing errors.
"""

import json
from typing import Any

from django.http import HttpRequest


class RequestParseException(Exception):
    """Raised when we receive a bad request from the client."""

    def __init__(self, message: str):
        self.message = message
        super().__init__(message)


class RequestParserService:

    def parse_json(self, request: HttpRequest) -> dict[str, Any]:

        raw_bytes = request.body

        # check if the request has a body
        if not raw_bytes:
            raise RequestParseException("expected body for request")

        # parse request into json object
        try:
            payload = json.loads(raw_bytes)

        except (UnicodeDecodeError, json.JSONDecodeError):
            raise RequestParseException(f"invalid JSON body")

        # ensure we end up with a json dict object
        if not isinstance(payload, dict):
            raise RequestParseException("JSON body must be an object")

        return payload


request_parser_service = RequestParserService()
