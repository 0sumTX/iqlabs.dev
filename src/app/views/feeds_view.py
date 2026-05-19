from django.http import HttpRequest, JsonResponse

from app.services.receipt_feed_service import ReceiptFeedException, receipt_feed_service
from app.views.api_view import ApiView


class FeedsView(ApiView):
    def get(self, request: HttpRequest):
        status = 200
        result = {"request_id": request.request_id}

        try:
            feeds = receipt_feed_service.list_feeds(request.user)
            result["feeds"] = feeds
        except ReceiptFeedException as exc:
            status = 400
            result["error"] = exc.message

        return JsonResponse(result, status=status)
