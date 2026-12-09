from django.urls import path
from rest_framework.routers import DefaultRouter
from .views import CategoryViewSet, ExpiryClear, ExpiryList, ExpiryUpdate, InventoryTransactionViewSet, ProductViewSet

from .selling import SellingAdd, SellingEdit, SellingList, SellingRemove

router = DefaultRouter()
router.register("categories", CategoryViewSet, basename="categories")
router.register("products", ProductViewSet, basename="products")
router.register("inventory", InventoryTransactionViewSet, basename="inventory")
urlpatterns = [
    path("selling/", SellingList.as_view()),
    path("selling/add/", SellingAdd.as_view()),
    path("selling/remove/", SellingRemove.as_view()),
    path("selling/edit/", SellingEdit.as_view()),
    path("expiry/", ExpiryList.as_view()),
    path("expiry/<int:pk>/", ExpiryUpdate.as_view()),
    path("expiry/<int:pk>/clear/", ExpiryClear.as_view()),
] + router.urls
