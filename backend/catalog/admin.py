from django.contrib import admin
from .models import Category, Clearance, InventoryTransaction, Product, ProductPack, StockBatch

admin.site.register([Category, Product, ProductPack, StockBatch, InventoryTransaction, Clearance])
