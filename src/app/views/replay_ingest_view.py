from django.http import JsonResponse, HttpRequest

from app.services.request_parser_service import request_parser_service
from app.services.upload_ingest_service import UploadIngestException
from app.services.validation_service import validation_service, ValidationException
from app.services.replay_service import replay_service, ReplayServiceException
from app.views.api_view import ApiView
from core.logging import logger


class ReplayIngestView(ApiView):
    def post(self, request: HttpRequest):
        status = 200
        result = {"request_id": request.request_id}

        try:
            payload = request_parser_service.parse_json(request)
            validation_service.require_fields(payload, ["session_pubkey", "payload_base64"])

            session_pubkey = payload["session_pubkey"]
            payload_base64 = payload["payload_base64"]

            validation_service.validate_pda(session_pubkey)
            stored_bytes = replay_service.ingest_payload(session_pubkey, payload_base64)

            result["stored"] = True
            result["bytes"] = stored_bytes
        except (ValidationException, UploadIngestException) as exc:
            logger.warning(str(exc))
            result["error"] = str(exc)
            status = 400
        except ReplayServiceException as exc:
            logger.error(str(exc))
            result["error"] = str(exc)
            status = 500

        return JsonResponse(result, status=status)
