from django.http import JsonResponse

import logging

from app.services.rpc_client import rpc_client
from app.services.validation_service import validation_service, ValidationException
from app.views.api_view import ApiView

logger = logging.getLogger(__name__)

class SessionsPeekView(ApiView):

  def get(self, request, session_pubkey):
    
    status = 200
    result = {"request_id": request.request_id}

    # validate session_pubkey
    try:
      validation_service.validate_pda(session_pubkey)
      result["result"] = rpc_client.get_account_info(session_pubkey)

    except ValidationException as exc:
      logger.warning(str(exc))
      result["error"] = str(exc)
      status = 400

    return JsonResponse(
      result,
      status=status
    )
