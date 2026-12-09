from rest_framework.routers import DefaultRouter
from .views import PurchaseViewSet, VendorViewSet

router = DefaultRouter()
router.register("vendors", VendorViewSet, basename="vendors")
router.register("purchases", PurchaseViewSet, basename="purchases")
urlpatterns = router.urls
