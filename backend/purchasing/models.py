from django.conf import settings
from django.db import models


class Vendor(models.Model):
    """A supplier. `category` is what they supply (Vegetables, Chocolates...)."""
    name = models.CharField(max_length=120, unique=True)
    phone = models.CharField(max_length=20, blank=True)
    address = models.CharField(max_length=250, blank=True)
    category = models.ForeignKey("catalog.Category", null=True, blank=True, on_delete=models.SET_NULL, related_name="vendors")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class Purchase(models.Model):
    vendor = models.ForeignKey(Vendor, on_delete=models.PROTECT, related_name="purchases")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    total_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    note = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class PurchaseItem(models.Model):
    """One purchase line: boxes (pack set) or loose stock. quantity = number of packs, or loose amount in the product's unit.
    unit_cost = price of ONE pack (or one loose unit). Expiry date is compulsory; the alert fires alert_days before it."""
    purchase = models.ForeignKey(Purchase, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey("catalog.Product", on_delete=models.PROTECT, related_name="purchase_items")
    pack = models.ForeignKey("catalog.ProductPack", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    pack_label = models.CharField(max_length=60, blank=True)  # '' = loose
    quantity = models.DecimalField(max_digits=12, decimal_places=3)
    size = models.DecimalField(max_digits=12, decimal_places=3, default=1)  # base units per quantity step
    unit_cost = models.DecimalField(max_digits=10, decimal_places=2)
    expiry_date = models.DateField(null=True, blank=True)  # empty only on bills made before expiry tracking
    alert_days = models.PositiveSmallIntegerField(default=10)
    barcode = models.CharField(max_length=50, blank=True)


class VendorPayment(models.Model):
    """Money paid to a vendor. `purchase` is set when paid against one bill, empty for a general payment."""
    METHODS = [("cash", "Cash"), ("upi", "UPI"), ("bank", "Bank transfer"), ("cheque", "Cheque")]
    vendor = models.ForeignKey(Vendor, on_delete=models.PROTECT, related_name="payments")
    purchase = models.ForeignKey(Purchase, null=True, blank=True, on_delete=models.SET_NULL, related_name="payments")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    payment_method = models.CharField(max_length=10, choices=METHODS, default="cash")
    note = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
