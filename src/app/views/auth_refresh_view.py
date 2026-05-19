"""Auth refresh view."""

from django.http import HttpRequest, JsonResponse

from app.services.container import auth_service, request_parser_service, validation_service
from app.services.exceptions import AuthException, RequestParseException, ValidationException
from app.views.api_view import ApiView
from app.views.auth_utils import serialize_user


class AuthRefreshView(ApiView):
    def post(self, request: HttpRequest):
        status = 200
        result = {"request_id": request.request_id}

        try:
            payload = request_parser_service.parse_json(request)
            refresh_token = validation_service.validate_refresh_payload(payload)

            user, access_token = auth_service.refresh_access_token(refresh_token)
            result["access_token"] = access_token
            result["refresh_token"] = refresh_token
            result["user"] = serialize_user(user)

        except (RequestParseException, ValidationException) as e:
            status = 400
            result["error"] = str(e)

        except AuthException as e:
            status = 401
            result["error"] = str(e)

        return JsonResponse(result, status=status)
