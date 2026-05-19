"""Auth password reset view."""

from django.http import HttpRequest, JsonResponse

from app.services.container import auth_service, request_parser_service, validation_service
from app.services.exceptions import AuthException, RequestParseException, ValidationException
from app.views.api_view import ApiView
from app.views.auth_utils import serialize_user


class AuthPasswordResetView(ApiView):
    def post(self, request: HttpRequest):
        status = 200
        result = {"request_id": request.request_id}

        user = getattr(request, "user", None)
        if not user or not getattr(user, "is_authenticated", False):
            result["error"] = "missing access token"
            return JsonResponse(result, status=401)

        try:
            payload = request_parser_service.parse_json(request)
            new_password = validation_service.validate_password_reset_payload(payload)

            user = auth_service.reset_password_for_user(user, new_password)
            result["ok"] = True
            result["user"] = serialize_user(user)

        except (RequestParseException, ValidationException) as e:
            status = 400
            result["error"] = str(e)

        except AuthException as e:
            status = 401
            result["error"] = str(e)

        return JsonResponse(result, status=status)
