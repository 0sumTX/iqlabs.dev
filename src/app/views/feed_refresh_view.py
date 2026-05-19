from django.http import HttpRequest, JsonResponse

import logging

from app.services.receipt_feed_service import ReceiptFeedException, receipt_feed_service
from app.views.api_view import ApiView

logger = logging.getLogger(__name__)


class FeedRefreshView(ApiView):
    def post(self, request: HttpRequest, feed_slug: str):
        status = 200
        result = {"request_id": request.request_id}

        try:
            preview = receipt_feed_service.refresh_feed_preview(feed_slug)
            result["preview"] = preview
        except ReceiptFeedException as exc:
            status = 400
            result["error"] = exc.message
        except Exception as exc:
            logger.exception("feed refresh failed: %s", exc)
            status = 500
            result["error"] = "internal error"

        return JsonResponse(result, status=status)
