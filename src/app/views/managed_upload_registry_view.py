from django.http import HttpRequest, JsonResponse

from app.services.managed_upload_registry_service import (
    ManagedUploadRegistryException,
    managed_upload_registry_service,
)
from app.views.api_view import ApiView


class ManagedUploadRegistryView(ApiView):
    def get(self, request: HttpRequest):
        status = 200
        result = {"request_id": request.request_id}

        if request.user is None:
            result["error"] = "missing user"
            return JsonResponse(result, status=401)

        limit = 100
        offset = 0

        try:
            limit_param = request.GET.get("limit")
            offset_param = request.GET.get("offset")

            if limit_param is not None:
                limit = int(limit_param)
            if offset_param is not None:
                offset = int(offset_param)

            uploads, total = managed_upload_registry_service.list_for_user(
                request.user,
                limit=limit,
                offset=offset,
            )
            result["uploads"] = uploads
            result["total"] = total
        except ValueError:
            status = 400
            result["error"] = "limit and offset must be integers"
        except ManagedUploadRegistryException as e:
            status = 400
            result["error"] = e.message

        return JsonResponse(result, status=status)
