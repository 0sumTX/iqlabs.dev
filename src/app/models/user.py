"""
User model. 

This is used to represent all our users and define them in our database.
"""
import uuid

from django.contrib.auth.models import AbstractUser
from django.db import models

from .user_manager import UserManager

class User(AbstractUser):
  
  def __str__(self) -> str:
    return self.email
  
  id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

  # replace django's default manager with our UserManager
  objects = UserManager()

  username = None
  email = models.EmailField(unique=True)
  must_reset_password = models.BooleanField(default=False)
  USERNAME_FIELD = "email" # use email field as the unique identifier for authentication
  REQUIRED_FIELDS = []
