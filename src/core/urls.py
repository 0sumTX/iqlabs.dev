"""
URL configuration for core project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/5.2/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""

from django.contrib import admin
from django.urls import path

from app.views.health_view import HealthView
from app.views.auth_login_view import AuthLoginView
from app.views.auth_logout_view import AuthLogoutView
from app.views.auth_password_reset_view import AuthPasswordResetView
from app.views.auth_refresh_view import AuthRefreshView
from app.views.auth_register_view import AuthRegisterView
from app.views.sessions_peek_view import SessionsPeekView
from app.views.sessions_download_view import SessionsDownloadView
from app.views.uploads_file_view import UploadsFileView
from app.views.managed_wallet_view import ManagedWalletView
from app.views.managed_wallet_balance_view import ManagedWalletBalanceView
from app.views.managed_upload_registry_view import ManagedUploadRegistryView
from app.views.feeds_view import FeedsView
from app.views.feed_refresh_view import FeedRefreshView
from app.views.feed_publish_view import FeedPublishView
from app.views.polymarket_resolve_view import PolymarketResolveView
from app.views.polymarket_save_view import PolymarketSaveView
from app.views.polymarket_publish_view import PolymarketPublishView
from app.views.polymarket_snapshot_view import PolymarketSnapshotView
from app.views.gallery_stats_view import GalleryStatsView
from app.views.inbox_view import InboxView
from app.views.inbox_init_view import InboxInitView
from app.views.inbox_message_view import InboxMessageView
from app.views.replay_ingest_view import ReplayIngestView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("health/", HealthView.as_view(), name="health"),
    path("auth/register/", AuthRegisterView.as_view(), name="auth-register"),
    path("auth/login/", AuthLoginView.as_view(), name="auth-login"),
    path("auth/refresh/", AuthRefreshView.as_view(), name="auth-refresh"),
    path("auth/logout/", AuthLogoutView.as_view(), name="auth-logout"),
    path("auth/password/reset/", AuthPasswordResetView.as_view(), name="auth-password-reset"),
    path("sessions/<str:session_pubkey>/peek", SessionsPeekView.as_view(), name="sessions-peek"),
    path("sessions/<str:session_pda>/download", SessionsDownloadView.as_view(), name="sessions-download"),
    path("uploads/file", UploadsFileView.as_view(), name="uploads-file"),
    path("uploads/managed/registry", ManagedUploadRegistryView.as_view(), name="uploads-managed-registry"),
    path("managed-wallet", ManagedWalletView.as_view(), name="managed-wallet"),
    path("managed-wallet/balance", ManagedWalletBalanceView.as_view(), name="managed-wallet-balance"),
    path("feeds", FeedsView.as_view(), name="feeds"),
    path("feeds/<str:feed_slug>/refresh", FeedRefreshView.as_view(), name="feed-refresh"),
    path("feeds/<str:feed_slug>/publish", FeedPublishView.as_view(), name="feed-publish"),
    path("polymarket/resolve", PolymarketResolveView.as_view(), name="polymarket-resolve"),
    path("polymarket/snapshot", PolymarketSnapshotView.as_view(), name="polymarket-snapshot"),
    path("polymarket/save", PolymarketSaveView.as_view(), name="polymarket-save"),
    path("polymarket/publish", PolymarketPublishView.as_view(), name="polymarket-publish"),
    path("gallery/stats", GalleryStatsView.as_view(), name="gallery-stats"),
    path("inbox/init", InboxInitView.as_view(), name="inbox-init"),
    path("inbox/<str:inbox_pda>", InboxView.as_view(), name="inbox"),
    path("inbox/message/<str:signature>", InboxMessageView.as_view(), name="inbox-message"),
    path("replay/ingest", ReplayIngestView.as_view(), name="replay-ingest"),
]
