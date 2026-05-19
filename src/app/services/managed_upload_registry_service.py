from django.db.models import Sum, Value
from django.db.models.functions import Coalesce

from app.models.managed_upload_registry import ManagedUploadRegistry


class ManagedUploadRegistryException(Exception):
    def __init__(self, message: str):
        self.message = message
        super().__init__(message)


class ManagedUploadRegistryService:
    def record_started_upload(
        self,
        *,
        user,
        session_pubkey: str,
        upload_method: str | None = "managed",
    ):
        if user is None:
            raise ManagedUploadRegistryException("missing user")
        if not session_pubkey:
            raise ManagedUploadRegistryException("missing session pubkey")

        existing = ManagedUploadRegistry.objects.filter(
            session_pubkey=session_pubkey
        ).first()

        if existing:
            if existing.user_id != user.id:
                raise ManagedUploadRegistryException("session already registered")
            if existing.status == "completed":
                return existing
            existing.status = "uploading"
            existing.upload_method = upload_method
            existing.save()
            return existing

        return ManagedUploadRegistry.objects.create(
            user=user,
            session_pubkey=session_pubkey,
            status="uploading",
            upload_method=upload_method,
        )

    def record_failed_upload(
        self,
        *,
        user,
        session_pubkey: str,
        size_bytes: int | None = None,
        chunk_count: int | None = None,
        upload_method: str | None = "managed",
    ):
        if user is None:
            raise ManagedUploadRegistryException("missing user")
        if not session_pubkey:
            raise ManagedUploadRegistryException("missing session pubkey")

        existing = ManagedUploadRegistry.objects.filter(
            session_pubkey=session_pubkey
        ).first()

        if existing:
            if existing.user_id != user.id:
                raise ManagedUploadRegistryException("session already registered")
            existing.size_bytes = size_bytes
            existing.chunk_count = chunk_count
            existing.status = "failed"
            existing.upload_method = upload_method
            existing.save()
            return existing

        return ManagedUploadRegistry.objects.create(
            user=user,
            session_pubkey=session_pubkey,
            size_bytes=size_bytes,
            chunk_count=chunk_count,
            status="failed",
            upload_method=upload_method,
        )

    def record_completed_upload(
        self,
        *,
        user,
        session_pubkey: str,
        size_bytes: int | None,
        chunk_count: int | None,
        upload_method: str | None = "managed",
    ):
        if user is None:
            raise ManagedUploadRegistryException("missing user")
        if not session_pubkey:
            raise ManagedUploadRegistryException("missing session pubkey")

        existing = ManagedUploadRegistry.objects.filter(
            session_pubkey=session_pubkey
        ).first()

        if existing:
            if existing.user_id != user.id:
                raise ManagedUploadRegistryException("session already registered")
            existing.size_bytes = size_bytes
            existing.chunk_count = chunk_count
            existing.status = "completed"
            existing.upload_method = upload_method
            existing.save()
            return existing

        return ManagedUploadRegistry.objects.create(
            user=user,
            session_pubkey=session_pubkey,
            size_bytes=size_bytes,
            chunk_count=chunk_count,
            status="completed",
            upload_method=upload_method,
        )

    def list_for_user(self, user, *, limit: int, offset: int):
        if user is None:
            raise ManagedUploadRegistryException("missing user")
        if limit < 0 or offset < 0:
            raise ManagedUploadRegistryException("limit and offset must be non-negative")

        queryset = ManagedUploadRegistry.objects.filter(user=user).order_by("-created_at")
        total = queryset.count()
        entries = list(queryset[offset : offset + limit])

        uploads = []
        for entry in entries:
            uploads.append(
                {
                    "id": str(entry.id),
                    "session_pubkey": entry.session_pubkey,
                    "size_bytes": entry.size_bytes,
                    "chunk_count": entry.chunk_count,
                    "upload_method": entry.upload_method,
                    "status": entry.status,
                    "created_at": entry.created_at.isoformat(),
                }
            )

        return uploads, total

    def get_global_stats(self):
        total_count = ManagedUploadRegistry.objects.count()
        totals = ManagedUploadRegistry.objects.aggregate(
            total_storage_bytes=Coalesce(Sum("size_bytes"), Value(0))
        )
        total_storage_bytes = int(totals.get("total_storage_bytes") or 0)
        return total_count, total_storage_bytes


managed_upload_registry_service = ManagedUploadRegistryService()
