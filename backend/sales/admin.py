from django.contrib import admin
from .models import Order, OrderItem, Payment, ShopProfile
admin.site.register([Order, OrderItem, Payment, ShopProfile])
