from django.contrib.auth import authenticate

from app.models.user import User
from app.models.user_refresh_token import UserRefreshToken

class UserDAO:

    def create(self, *, email: str, password: str):
        return self.create_user(email=email, password=password)

    def create_user(self, *, email: str, password: str):
        return User.objects.create_user(email=email, password=password)

    def authenticate(self, *, email: str, password: str):
        return authenticate(email=email, password=password)
    
    def get_by_email(self, email: str):
        return User.objects.get(email=email)
    
    def get_by_id(self, user_id: str):
        return User.objects.filter(id=user_id).first()

    def exists_by_email(self, email: str):
        return User.objects.filter(email=email).exists()

    def delete_refresh_tokens_for_user(self, user):
        return UserRefreshToken.objects.filter(user=user).delete()

    def create_refresh_token_record(
        self,
        *,
        user,
        refresh_token_hash: str,
        expires_at,
        user_agent: str | None = None,
        ip_address: str | None = None,
    ):
        return UserRefreshToken.objects.create(
            user=user,
            refresh_token_hash=refresh_token_hash,
            expires_at=expires_at,
            user_agent=user_agent,
            ip_address=ip_address,
        )

    def get_refresh_token_record_by_hash(self, refresh_token_hash: str):
        return (
            UserRefreshToken.objects.select_related("user")
            .filter(refresh_token_hash=refresh_token_hash)
            .first()
        )

    def delete_refresh_token_record_by_hash(self, refresh_token_hash: str):
        return UserRefreshToken.objects.filter(
            refresh_token_hash=refresh_token_hash
        ).delete()


user_dao = UserDAO()
