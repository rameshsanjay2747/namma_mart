from django.urls import path
from rest_framework.routers import DefaultRouter
from .views import OrderViewSet, ShopSettings

router = DefaultRouter()
router.register("orders", OrderViewSet, basename="orders")
urlpatterns = [path("settings/shop/", ShopSettings.as_view())] + router.urls
