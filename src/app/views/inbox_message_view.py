from django.http import HttpRequest, JsonResponse

import logging

from app.services.inbox_service import inbox_service, InboxServiceException
from app.views.api_view import ApiView

logger = logging.getLogger(__name__)


class InboxMessageView(ApiView):
    def get(self, request: HttpRequest, signature: str):
        status = 200
        result = {"request_id": request.request_id}

        try:
            result["message"] = inbox_service.get_message_from_signature(signature)
        except InboxServiceException as exc:
            logger.warning(str(exc))
            result["error"] = exc.message
            status = 400

        return JsonResponse(result, status=status)
