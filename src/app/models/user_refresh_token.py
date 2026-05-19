"""User refresh token record."""
import uuid

from datetime import timedelta

from django.conf import settings 
from django.db import models
from django.utils import timezone

class UserRefreshToken(models.Model):
  id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=True)

  # link this back to a user - each record belongs to exactly one user
  user = models.ForeignKey(
    settings.AUTH_USER_MODEL,
    on_delete=models.CASCADE,
    related_name="refresh_tokens",
    db_index=True,
  )

  # allows a client to get a new access token without exposing the token itself (just a hash of it)
  refresh_token_hash = models.CharField(max_length=255)

  # metadata of how the user is accessing our site (which browser etc)
  user_agent = models.CharField(max_length=512, null=True, blank=True)

  # ip of the user's login - allows us to ban problematic users
  ip_address = models.GenericIPAddressField(null=True, blank=True)

  # validation fields 
  created_at = models.DateTimeField(auto_now_add=True)
  expires_at = models.DateTimeField()
  revoked_at = models.DateTimeField(null=True, blank=True)

  # database-level configuration
  class Meta:

    # set db table name
    db_table = "user_refresh_tokens"

    # enhance lookups, minimize number of rows fetched during common lookups
    indexes = [
      models.Index(fields=["user", "expires_at"]),
    ]

  @property
  def is_revoked(self) -> bool:
    return self.revoked_at is not None
    
  @property
  def is_expired(self) -> bool:
    return timezone.now() >= self.expires_at
    
  @property
  def default_expires_at(cls) -> timezone.datetime:
    # refresh token valid for 30 days
    return timezone.now() + timedelta(days=30)
