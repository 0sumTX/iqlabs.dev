"""
Health Class-Based view.

Basic sanity check to determine if this backend is online, as well
as check the health of the rpc.
"""
from django.http import HttpResponseNotAllowed, JsonResponse

from app.services.rpc_client import rpc_client
from app.views.api_view import ApiView

class HealthView(ApiView):

  def get(self, request):
    """Health method. Tells us if the backend and rpc are online
    """
    status = 200
    result = {"request_id": request.request_id}

    health = rpc_client.get_health()
    rpc_ok = health.get("ok", False)

    api_status = "ok" if rpc_ok else "degraded"
    rpc_status = "healthy" if rpc_ok else "unhealthy"
    status = 200 if rpc_ok else 503

    result["status"] = api_status
    result["rpc"] = rpc_status
    result["latest_blockhash"] = health.get("blockhash")
    
    return JsonResponse(result, status=status)
    
  def post(self, request, *args, **kwargs):
    # Explicitly disallow POST requests
    return HttpResponseNotAllowed(['GET'])
