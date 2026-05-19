from django.http import HttpRequest, JsonResponse

from core.logging import logger

from app.services.receipt_feed_service import ReceiptFeedException, receipt_feed_service
from app.services.request_parser_service import request_parser_service, RequestParseException
from app.views.api_view import ApiView


class PolymarketResolveView(ApiView):
    def post(self, request: HttpRequest):
        status = 200
        result = {"request_id": request.request_id}

        try:
            payload = request_parser_service.parse_json(request)
            resolved = receipt_feed_service.resolve_polymarket_url(payload)
            result.update(resolved)
        except RequestParseException as exc:
            status = 400
            result["error"] = exc.message
        except ReceiptFeedException as exc:
            status = 400
            result["error"] = exc.message
        except Exception as exc:
            logger.exception("polymarket resolve failed: %s", exc)
            status = 500
            result["error"] = "internal error"

        return JsonResponse(result, status=status)
