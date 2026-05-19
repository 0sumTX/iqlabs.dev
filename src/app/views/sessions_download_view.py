from django.http import JsonResponse, FileResponse

from app.services.validation_service import validation_service, ValidationException
from app.services.session_assembly_service import (
    session_assembly_service,
    SessionAssemblyException,
)
from app.views.api_view import ApiView
from core.logging import logger

class SessionsDownloadView(ApiView):
  def get(self, request, session_pda):

    status = 200
    result = {"request_id": request.request_id}

    try:
      # validate session_pubkey
      validation_service.validate_pda(session_pda)

      # assemble file and gather data for response
      payload = session_assembly_service.assemble_session(session_pda)

      if payload.get("file"):
        # create response
        resp = FileResponse(
          payload["file"],
          as_attachment=True,
          filename=payload["filename"]
        )
        resp["X-File-Extension"] = payload["ext"]
      else:
        result["replay_queued"] = True
        result["progress_percent"] = payload.get("progress_percent")
        result["eta_seconds"] = payload.get("eta_seconds")
        status = 202
        resp = JsonResponse(result, status=status)
        resp["Retry-After"] = "5"

    except (ValidationException, SessionAssemblyException) as exc:
      logger.warning(str(exc))
      result["error"] = str(exc)
      status = 400
      resp =  JsonResponse(result, status=status)

    return resp
