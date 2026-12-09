from django.contrib import admin
from .models import Purchase, PurchaseItem, Vendor, VendorPayment
admin.site.register(Vendor)
admin.site.register(Purchase)
admin.site.register(PurchaseItem)
admin.site.register(VendorPayment)
