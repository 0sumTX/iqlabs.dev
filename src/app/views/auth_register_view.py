"""
AuthRegister Class-Based View.

Handle creation of user accounts.
"""
from django.http import JsonResponse, HttpRequest

import logging
from app.services.exceptions import RequestParseException, ValidationException, AuthException
from app.services.container import request_parser_service, validation_service, auth_service
from app.views.api_view import ApiView
from app.views.auth_utils import serialize_user

logger = logging.getLogger(__name__)

class AuthRegisterView(ApiView):

  def get(self, request: HttpRequest):
    pass

  def post(self, request: HttpRequest):
    """Create a new user.
    """
    status = 200
    result = {"request_id": request.request_id}

    try:
      # parse request body
      payload = request_parser_service.parse_json(request)

      # validate payload
      email, password = validation_service.validate_register_payload(payload)

      # register user
      user = auth_service.register_user(email, password)
      access_token, refresh_token = auth_service.issue_tokens_for_user(
          user,
          user_agent=getattr(request, "user_agent", None),
          ip=getattr(request, "client_ip", None),
      )
      # log the user created here
      logger.info(f"created user successfully: {email} | {request.request_id}")
      # set status code after success
      status = 201
      result["ok"] = True 
      result["access_token"] = access_token
      result["refresh_token"] = refresh_token
      result["user"] = serialize_user(user)

    except (RequestParseException, ValidationException, AuthException) as e:
      status = 400
      result["error"] = str(e)

    return JsonResponse(result, status=status)
