from django.urls import path
from rest_framework.routers import DefaultRouter
from . import shop

router = DefaultRouter()
router.register("addresses", shop.AddressViewSet, basename="shop-addresses")

urlpatterns = [
    path("info/", shop.ShopInfo.as_view()),
    path("categories/", shop.ShopCategories.as_view()),
    path("products/", shop.ShopProducts.as_view()),
    path("cart/", shop.CartView.as_view()),
    path("checkout/", shop.CheckoutView.as_view()),
    path("orders/", shop.MyOrders.as_view()),
    path("orders/<int:pk>/cancel/", shop.CancelMyOrder.as_view()),
] + router.urls
