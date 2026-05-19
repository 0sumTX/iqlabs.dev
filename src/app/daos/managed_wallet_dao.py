from app.models.managed_wallet import ManagedWallet


class ManagedWalletDAO:
    def get_by_user(self, user):
        return ManagedWallet.objects.get(user=user)

    def get_by_username(self, username: str):
        return ManagedWallet.objects.get(user__username=username)

    def get_by_pubkey(self, pubkey: str):
        return ManagedWallet.objects.get(pubkey=pubkey)

    def exists_by_pubkey(self, pubkey: str) -> bool:
        return ManagedWallet.objects.filter(pubkey=pubkey).exists()

    def exists_for_user(self, user) -> bool:
        return ManagedWallet.objects.filter(user=user).exists()

    def create(self, *, user, pubkey, encrypted_secret):
        return ManagedWallet.objects.create(
            user=user,
            pubkey=pubkey,
            encrypted_secret=encrypted_secret,
        )


managed_wallet_dao = ManagedWalletDAO()
