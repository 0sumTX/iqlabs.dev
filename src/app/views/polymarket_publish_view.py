from django.http import HttpRequest, JsonResponse

from core.logging import logger

from app.services.receipt_feed_service import ReceiptFeedException, receipt_feed_service
from app.services.request_parser_service import RequestParseException, request_parser_service
from app.views.api_view import ApiView


class PolymarketPublishView(ApiView):
    def post(self, request: HttpRequest):
        status = 200
        result = {"request_id": request.request_id}

        user = getattr(request, "user", None)
        if user is None or not getattr(user, "is_authenticated", False):
            result["error"] = "missing user"
            return JsonResponse(result, status=401)

        try:
            payload = request_parser_service.parse_json(request)
            publish = receipt_feed_service.publish_polymarket_snapshot(payload, user)
            result.update(publish)
        except RequestParseException as exc:
            status = 400
            result["error"] = exc.message
        except ReceiptFeedException as exc:
            status = 400
            result["error"] = exc.message
        except Exception as exc:
            logger.exception("polymarket publish failed: %s", exc)
            status = 500
            result["error"] = "internal error"

        return JsonResponse(result, status=status)
