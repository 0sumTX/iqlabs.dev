from django.http import HttpRequest, JsonResponse

from core.logging import logger

from app.services.inbox_service import inbox_service, InboxServiceException
from app.views.api_view import ApiView


class InboxInitView(ApiView):
    def get(self, request: HttpRequest):
        status = 200
        result = {"request_id": request.request_id}

        if request.user is None:
            result["error"] = "missing user"
            return JsonResponse(result, status=401)

        try:
            inbox_pda = inbox_service.get_inbox_pda(request.user)
            if not inbox_service.inbox_exists(inbox_pda):
                result["error"] = "inbox not found"
                return JsonResponse(result, status=404)
            result["inbox_pda"] = inbox_pda
        except InboxServiceException as exc:
            logger.warning(str(exc))
            result["error"] = exc.message
            status = 400

        return JsonResponse(result, status=status)

    def post(self, request: HttpRequest):
        status = 200
        result = {"request_id": request.request_id}

        if request.user is None:
            result["error"] = "missing user"
            return JsonResponse(result, status=401)

        try:
            result.update(inbox_service.init_inbox(request.user))
        except InboxServiceException as exc:
            logger.warning(str(exc))
            result["error"] = exc.message
            status = 400

        return JsonResponse(result, status=status)
