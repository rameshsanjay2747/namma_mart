from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from accounts.urls import resource_urls

urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("api/auth/", include("accounts.urls")),
    path("api/", include(resource_urls)),
    path("api/", include("catalog.urls")),
    path("api/", include("sales.urls")),
    path("api/", include("purchasing.urls")),
    path("api/shop/", include("sales.shop_urls")),
    path("api/dashboard/", include("dashboard.urls")),
    path("api/finance/", include("finance.urls")),
]
urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)  # uploaded images (dev server)
