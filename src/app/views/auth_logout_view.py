"""Auth logout view."""

from django.http import HttpRequest, JsonResponse

from app.services.container import auth_service, request_parser_service, validation_service
from app.services.exceptions import AuthException, RequestParseException, ValidationException
from app.views.api_view import ApiView


class AuthLogoutView(ApiView):
    def post(self, request: HttpRequest):
        status = 200
        result = {"request_id": request.request_id}

        try:
            payload = request_parser_service.parse_json(request)
            refresh_token = validation_service.validate_logout_payload(payload)

            auth_service.logout_refresh_token(refresh_token)
            result["ok"] = True

        except (RequestParseException, ValidationException) as e:
            status = 400
            result["error"] = str(e)

        except AuthException as e:
            status = 401
            result["error"] = str(e)

        return JsonResponse(result, status=status)
