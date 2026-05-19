from django.http import HttpRequest, JsonResponse

from app.services.managed_upload_registry_service import (
    managed_upload_registry_service,
)
from app.views.api_view import ApiView
from core.logging import logger


class GalleryStatsView(ApiView):
    def get(self, request: HttpRequest):
        status = 200
        result = {"request_id": request.request_id}

        try:
            total_count, total_storage_bytes = (
                managed_upload_registry_service.get_global_stats()
            )
            result.update(
                {
                    "totalCount": total_count,
                    "totalStorageBytes": total_storage_bytes,
                    "total_count": total_count,
                    "total_storage_bytes": total_storage_bytes,
                }
            )
        except Exception as exc:
            logger.exception(f"gallery stats fetch failed: {exc}")
            status = 500
            result["error"] = "failed to load stats"

        return JsonResponse(result, status=status)
