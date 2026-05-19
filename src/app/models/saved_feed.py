"""
Saved feed model.

Stores custom feeds created by users for reuse.
"""
import uuid

from django.conf import settings
from django.db import models


class SavedFeed(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    slug = models.CharField(max_length=200, unique=True)
    name = models.CharField(max_length=255)
    feed_id_hex = models.CharField(max_length=64, unique=True)
    ttl_seconds = models.IntegerField(default=0)
    value_type = models.IntegerField(default=0)
    decimals = models.IntegerField(default=0)
    display_unit = models.CharField(max_length=32, default="", blank=True)
    source = models.CharField(max_length=64, null=True, blank=True)
    program = models.CharField(max_length=32, default="feed-mvp")
    owner_pubkey = models.CharField(max_length=64, null=True, blank=True)
    yes_token = models.CharField(max_length=128, null=True, blank=True)
    no_token = models.CharField(max_length=128, null=True, blank=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="saved_feeds",
        null=True,
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
