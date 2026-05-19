import base64
from typing import Any

from solders.pubkey import Pubkey
from django.core.validators import validate_email


class ValidationException(Exception):
    """Raised when validation error occurrs."""

    def __init__(self, message: str):
        self.message = message
        super().__init__(message)


class ValidationService:

    def require_fields(self, payload: dict[str, Any], required_fields: list[str]):
        """Check if fields exist in the payload.

        If not, throw a class exception.
        """
        for field in required_fields:
            if field not in payload:
                raise ValidationException(f"missing {field} field in request body")

    def require_fields_not_empty(
        self, payload: dict[str, Any], required_fields: list[str]
    ):
        """Check if fields exist in the payload

        Additionally, ensure fields are strings and are not empty.
        """
        for field in required_fields:

            # is present, is string, and is not empty
            if field not in payload:
                raise ValidationException(f"missing {field} field in request body")

            val = payload[field]
            if not isinstance(val, str):
                raise ValidationException(f"field {field} must be a string")

            if val.strip() == "":
                raise ValidationException(f"field {field} cannot be empty")

        return

    def validate_register_payload(self, payload):

        fields = ["email", "password"]

        # check that all fields are present and not empty
        self.require_fields_not_empty(payload, fields)

        # normalize
        email = payload["email"].strip().lower()
        password = payload["password"]

        # validate email
        try:
            validate_email(email)
        except Exception:
            raise ValidationException("invalid email")

        # validate password
        # check password length
        if len(password) < 8:
            raise ValidationException("password must be at least 8 characters")
        if len(password) > 128:
            raise ValidationException("password too long")

        return email, password

    def validate_login_payload(self, payload):
        fields = ["email", "password"]
        self.require_fields_not_empty(payload, fields)

        email = payload["email"].strip().lower()
        password = payload["password"]

        try:
            validate_email(email)
        except Exception:
            raise ValidationException("invalid email")

        return email, password

    def validate_refresh_payload(self, payload):
        fields = ["refresh_token"]
        self.require_fields_not_empty(payload, fields)
        return payload["refresh_token"].strip()

    def validate_logout_payload(self, payload):
        return self.validate_refresh_payload(payload)

    def validate_password_reset_payload(self, payload):
        fields = ["new_password"]
        self.require_fields_not_empty(payload, fields)

        password = payload["new_password"]
        if len(password) < 8:
            raise ValidationException("password must be at least 8 characters")
        if len(password) > 128:
            raise ValidationException("password too long")

        return password

    def validate_pda(self, pda: str):
        """Validate a pda.

        Ensure the PDA is off the Ed25519 curve.
        """
        try:
            # parse pda from string
            pda_addr = Pubkey.from_string(pda)

            # ensure the pda is off-curve
            if pda_addr.is_on_curve():
                raise ValidationException("invalid pda")

        except Exception as e:
            raise ValidationException(str(e))


validation_service = ValidationService()
