from django.http import HttpRequest, JsonResponse

from app.services.managed_wallet_service import ManagedWalletException, managed_wallet_service
from app.views.api_view import ApiView


class ManagedWalletView(ApiView):
    def get(self, request: HttpRequest):
        status = 200
        result = {"request_id": request.request_id}

        try:
            wallet = managed_wallet_service.get_for_user(request.user)
            result["public_key"] = wallet.pubkey
        except ManagedWalletException as exc:
            status = 404
            result["error"] = exc.message

        return JsonResponse(result, status=status)

    def post(self, request: HttpRequest):
        status = 201
        result = {"request_id": request.request_id}

        try:
            wallet = managed_wallet_service.create_for_user(request.user)
            result["public_key"] = wallet.pubkey
        except ManagedWalletException as exc:
            status = 409
            result["error"] = exc.message

        return JsonResponse(result, status=status)
