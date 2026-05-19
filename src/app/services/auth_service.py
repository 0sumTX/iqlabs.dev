"""Authentication service."""

from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from app.daos.user_dao import user_dao
from app.models.user import User
from app.config import config
from app.security.auth_tokens import (
    create_access_token,
    generate_refresh_token,
    hash_refresh_token,
)


class AuthException(Exception):
    """Raised when we receive an email already in our db."""

    def __init__(self, message: str):
        self.message = message
        super().__init__(message)


class AuthService:
    def issue_tokens_for_user(
        self,
        user,
        user_agent: str | None = None,
        ip: str | None = None,
    ) -> tuple[str, str]:
        access_token = create_access_token(str(user.id))
        refresh_token = generate_refresh_token()
        refresh_token_hash = hash_refresh_token(refresh_token)
        expires_at = timezone.now() + timedelta(days=config.REFRESH_TOKEN_TTL_DAYS)

        user_dao.delete_refresh_tokens_for_user(user)
        user_dao.create_refresh_token_record(
            user=user,
            refresh_token_hash=refresh_token_hash,
            expires_at=expires_at,
            user_agent=user_agent,
            ip_address=ip,
        )

        return access_token, refresh_token

    def register_user(self, email: str, password: str):

        if user_dao.exists_by_email(email):
            raise AuthException("email already in use")

        with transaction.atomic():
            user = user_dao.create_user(email=email, password=password)
        return user

    def reset_password_for_user(self, user, new_password: str):
        if not user.is_active:
            raise AuthException("user is inactive")

        with transaction.atomic():
            user.set_password(new_password)
            update_fields = ["password"]
            if user.must_reset_password:
                user.must_reset_password = False
                update_fields.append("must_reset_password")
            user.save(update_fields=update_fields)
        return user

    def login_user(
        self,
        email: str,
        password: str,
        user_agent: str | None = None,
        ip: str | None = None,
    ) -> tuple[User, str, str]:

        user = user_dao.authenticate(email=email, password=password)
        if user is None:
            raise AuthException("invalid credentials")
        if not user.is_active:
            raise AuthException("user is inactive")

        access_token, refresh_token = self.issue_tokens_for_user(
            user,
            user_agent=user_agent,
            ip=ip,
        )

        return user, access_token, refresh_token

    def refresh_access_token(self, refresh_token: str) -> tuple[User, str]:
        refresh_token_hash = hash_refresh_token(refresh_token)
        refresh_record = user_dao.get_refresh_token_record_by_hash(refresh_token_hash)
        if refresh_record is None or refresh_record.is_expired:
            raise AuthException("invalid refresh token")
        if not refresh_record.user.is_active:
            raise AuthException("user is inactive")

        access_token = create_access_token(str(refresh_record.user.id))
        return refresh_record.user, access_token

    def logout_refresh_token(self, refresh_token: str) -> None:
        refresh_token_hash = hash_refresh_token(refresh_token)
        deleted_count, _ = user_dao.delete_refresh_token_record_by_hash(
            refresh_token_hash
        )
        if deleted_count == 0:
            raise AuthException("invalid refresh token")


auth_service = AuthService()
