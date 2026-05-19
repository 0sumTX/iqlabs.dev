"""
Managed upload registry model.

Stores upload history entries for managed uploads.
"""
import uuid

from django.conf import settings
from django.db import models


class ManagedUploadRegistry(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="managed_uploads",
    )

    session_pubkey = models.CharField(max_length=64, unique=True)
    size_bytes = models.BigIntegerField(null=True, blank=True)
    chunk_count = models.IntegerField(null=True, blank=True)
    status = models.CharField(max_length=32)
    upload_method = models.CharField(max_length=32, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
