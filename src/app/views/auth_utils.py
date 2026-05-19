"""Auth view helpers."""

from typing import Any

from app.models.user import User


def serialize_user(user: User) -> dict[str, Any]:
    created_at = user.date_joined.isoformat() if user.date_joined else ""
    updated_at = (user.last_login or user.date_joined)
    return {
        "id": str(user.id),
        "email": user.email,
        "must_reset_password": user.must_reset_password,
        "created_at": created_at,
        "updated_at": updated_at.isoformat() if updated_at else "",
        "last_login_at": user.last_login.isoformat() if user.last_login else None,
    }
