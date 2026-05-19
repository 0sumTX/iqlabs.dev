from django.contrib.auth.base_user import BaseUserManager

class UserManager(BaseUserManager):

  # specify that this manager is safe to use in migrations (overrides default behavior)
  use_in_migrations = True

  def create_user(self, email, password=None, **extra_fields):

    # validate email is present
    if not email:
        raise ValueError("Email is required to create a user")
    
    # parse email, make sure its clean for the database to process
    email = self.normalize_email(email)

    # create a user instance
    user = self.model(email=email, **extra_fields)

    # set password
    user.set_password(password)
    
    # commit the user to the database
    user.save(using=self._db)

    return user
  
  def create_superuser(self, email, password=None, **extra_fields):
     """Create a superuser.

     This type of user is capable of editing/removing/adding other users.
     """

     # set the django auth fields to True to mark that this is a superuser
     extra_fields.setdefault("is_staff", True)
     extra_fields.setdefault("is_superuser", True)
     extra_fields.setdefault("is_active", True)

     return self.create_user(email, password, **extra_fields)