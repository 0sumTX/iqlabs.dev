import json
import logging
from django.http import JsonResponse
from django_middleware_request_id import get_request_id

from app.daos.user_dao import user_dao
from app.security.auth_tokens import AuthCryptoException, verify_access_token
audit_logger = logging.getLogger("audit_logs")

PROTECTED_PATH_PREFIXES = [
    "/uploads/",
    "/uploads",
    "/managed-wallet",
]
LOG_BODY_EXCLUDE_PREFIXES = [
    "/uploads/",
    "/uploads",
    "/replay/ingest",
]


class AuthMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def _is_protected_path(self, path: str) -> bool:
        return any(path.startswith(prefix) for prefix in PROTECTED_PATH_PREFIXES)

    def _unauthorized(self, request, message: str):
        result = {"error": message}
        request_id = getattr(request, "request_id", None)
        if request_id:
            result["request_id"] = request_id
        return JsonResponse(result, status=401)

    def __call__(self, request):
        auth_header = request.META.get("HTTP_AUTHORIZATION", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[len("Bearer ") :].strip()
        else:
            token = ""

        if not token:
            if self._is_protected_path(request.path):
                return self._unauthorized(request, "missing access token")
            return self.get_response(request)

        try:
            payload = verify_access_token(token)
            user_id = payload.get("sub")
            if not user_id:
                return self._unauthorized(request, "invalid access token")
            user = user_dao.get_by_id(user_id)
            if user is None:
                return self._unauthorized(request, "invalid access token")
            request.user = user
            request.auth_payload = payload
        except AuthCryptoException:
            if self._is_protected_path(request.path):
                return self._unauthorized(request, "invalid access token")

        return self.get_response(request)


def _get_client_ip(request):
    forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded_for:
        return forwarded_for.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def _get_user_agent(request):
    return request.META.get("HTTP_USER_AGENT")


class AuditLogMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def _check_if_exclude_body(self, request):
        if request.method in ["POST", "PUT", "PATCH"] and \
            request.path.startswith(tuple(LOG_BODY_EXCLUDE_PREFIXES)):
            return True
        return False

    def __call__(self, request):

        exclude_body = False
        if request.body:
            exclude_body = self._check_if_exclude_body(request)

        # if a user hands us a request id, honor it 
        request_id = getattr(request, "request_id", None) or get_request_id()
        request.request_id = request_id  
        request.client_ip = _get_client_ip(request)
        request.user_agent = _get_user_agent(request)

        response = self.get_response(request)

        client_ip = request.client_ip or "unknown"
        user_agent = request.user_agent or "unknown"

        if response.status_code >= 500:
            log_fn = audit_logger.error
        elif response.status_code >= 400:
            log_fn = audit_logger.warning
        else:
            log_fn = audit_logger.info

        if exclude_body:
            log_fn(
                f"{request.method} {request.path} | "
                f"Status: {response.status_code} | "
                f"IP: {client_ip} | UA: {user_agent} | "
                f"ID: {request_id}"
            )
        elif request.body:
            log_fn(
                f"{request.method} {request.path} | "
                f"Status: {response.status_code} | "
                f"IP: {client_ip} | UA: {user_agent} | "
                f"Body: {request.body} | ID: {request_id}"
            )
        else:
            log_fn(
                f"{request.method} {request.path} | "
                f"Status: {response.status_code} | "
                f"IP: {client_ip} | UA: {user_agent} | ID: {request_id}"
            )
        return response
