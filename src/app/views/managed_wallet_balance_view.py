from django.http import HttpRequest, JsonResponse

from app.services.managed_wallet_service import ManagedWalletException, managed_wallet_service
from app.services.rpc_client import RpcException, RpcTimeoutException
from app.views.api_view import ApiView


class ManagedWalletBalanceView(ApiView):
    def get(self, request: HttpRequest):
        status = 200
        result = {"request_id": request.request_id}

        try:
            balance = managed_wallet_service.get_balance_for_user(request.user)
            result["balance_lamports"] = balance
        except ManagedWalletException as exc:
            status = 404
            result["error"] = exc.message
        except RpcTimeoutException as exc:
            status = 504
            result["error"] = exc.message
        except RpcException as exc:
            status = 502
            result["error"] = exc.message

        return JsonResponse(result, status=status)
