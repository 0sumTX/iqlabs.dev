from django.http import HttpRequest, JsonResponse

from core.logging import logger

from app.services.validation_service import validation_service, ValidationException
from app.services.inbox_service import inbox_service, InboxServiceException
from app.views.api_view import ApiView


class InboxView(ApiView):

    def get(self, request: HttpRequest, inbox_pda: str):
        status = 200
        result = {"request_id": request.request_id}

        try:
            validation_service.validate_pda(inbox_pda)
            result["signatures"] = inbox_service.list_message_signatures(inbox_pda)
        except (ValidationException, InboxServiceException) as exc:
            logger.warning(str(exc))
            result["error"] = str(exc)
            status = 400

        return JsonResponse(result, status=status)
