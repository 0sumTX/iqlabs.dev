from django.http import JsonResponse, HttpRequest

import logging

from app.services.request_parser_service import (
    request_parser_service,
)
from app.services.upload_workflow_service import upload_workflow_service
from app.services.validation_service import validation_service, ValidationException
from app.views.api_view import ApiView

logger = logging.getLogger(__name__)

class UploadsFileView(ApiView):
    def post(self, request: HttpRequest):

        status = 200
        result = {"request_id": request.request_id}

        try:
            # parse
            payload = request_parser_service.parse_json(request)

            # validate
            validation_service.require_fields(payload, ["data"])
            file_b64_str = payload["data"]

            # inscribe file
            res = upload_workflow_service.inscribe_file_to_solana(
                file_b64_str,
                request.user,
            )
            result["finalized_transaction"] = res

        except ValidationException as e:
            logger.warning(str(e))
            result["error"] = str(e)
            status = 400

        return JsonResponse(result, status=status)
