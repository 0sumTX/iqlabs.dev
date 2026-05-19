"""
Managed wallet model.

This code defines the managed wallet object in our database.
This object is used to allow us to bypass traditional wallet signing.
"""
import uuid

from django.conf import settings
from django.db import models


class ManagedWallet(models.Model):
  """
  """
  id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

  user = models.OneToOneField(
    settings.AUTH_USER_MODEL,
    on_delete=models.CASCADE,
    related_name="managed_wallet"
  )

  pubkey = models.CharField(max_length=64, unique=True)
  encrypted_secret = models.TextField()

  created_at = models.DateTimeField(auto_now_add=True)
  updated_at = models.DateTimeField(auto_now=True)
