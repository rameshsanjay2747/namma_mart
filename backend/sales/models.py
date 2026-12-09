from decimal import Decimal

from django.conf import settings
from django.db import models

D3 = dict(max_digits=12, decimal_places=3)


class Cart(models.Model):
    customer = models.OneToOneField("accounts.Customer", on_delete=models.CASCADE, related_name="cart")


class CartItem(models.Model):
    """pack empty = loose. quantity = number of packs, or the loose amount in the product's unit (0.5 kg)."""
    cart = models.ForeignKey(Cart, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey("catalog.Product", on_delete=models.CASCADE)
    pack = models.ForeignKey("catalog.ProductPack", null=True, blank=True, on_delete=models.CASCADE)
    quantity = models.DecimalField(default=Decimal("1"), **D3)


class Order(models.Model):
    STATUSES = ["pending", "confirmed", "packed", "out_for_delivery", "delivered", "cancelled"]
    TYPES = [("online", "Online"), ("pos", "POS counter")]
    customer = models.ForeignKey("accounts.Customer", on_delete=models.PROTECT, related_name="orders")
    address = models.ForeignKey("accounts.CustomerAddress", null=True, blank=True, on_delete=models.SET_NULL, related_name="orders")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="orders_created")
    assigned_staff = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="orders_assigned")
    order_type = models.CharField(max_length=10, choices=TYPES, default="online")
    mrp_total = models.DecimalField(max_digits=12, decimal_places=2, default=0)       # everything at MRP
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=0)        # at our selling prices
    discount_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)  # extra discount at the counter (639 -> 600)
    total_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)    # what the customer pays
    status = models.CharField(max_length=20, default="pending")
    created_at = models.DateTimeField(auto_now_add=True)


class OrderItem(models.Model):
    """One bill line. quantity x unit_price = amount, where quantity counts packs (size units each) or loose units."""
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey("catalog.Product", on_delete=models.PROTECT)
    pack = models.ForeignKey("catalog.ProductPack", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    pack_label = models.CharField(max_length=60, blank=True)  # '' = loose
    unit = models.CharField(max_length=10, blank=True)
    quantity = models.DecimalField(**D3)
    size = models.DecimalField(default=Decimal("1"), **D3)  # base units in one quantity step (pack size, or 1 for loose)
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    mrp = models.DecimalField(max_digits=10, decimal_places=2, default=0)  # 0 on old bills

    @property
    def base_qty(self):
        return self.quantity * self.size


class OrderItemBatch(models.Model):
    """Which stock batches a bill line was taken from, so cancelling puts stock back in the right batch."""
    item = models.ForeignKey(OrderItem, on_delete=models.CASCADE, related_name="allocations")
    batch = models.ForeignKey("catalog.StockBatch", on_delete=models.CASCADE, related_name="+")
    quantity = models.DecimalField(**D3)


class OrderStatusHistory(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="history")
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    status = models.CharField(max_length=20)
    created_at = models.DateTimeField(auto_now_add=True)


class Payment(models.Model):
    order = models.OneToOneField(Order, on_delete=models.CASCADE, related_name="payment")
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    payment_method = models.CharField(max_length=20, default="cash")
    payment_status = models.CharField(max_length=20, default="pending")  # pending / partial / paid / refunded / cancelled
    paid_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    # admin's choice for online orders: "full" = must collect everything, "partial" = balance may stay due
    collect_mode = models.CharField(max_length=10, default="full")


class PaymentEntry(models.Model):
    """One instalment received against an order. Payment.paid_amount is the running total of these."""
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="payment_entries")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    payment_method = models.CharField(max_length=20, default="cash")
    note = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class ShopProfile(models.Model):
    """Single row: the shop's name, logo and contact details shown on the website and printed on every bill."""
    name = models.CharField(max_length=120, default="Namma Mart")
    tagline = models.CharField(max_length=160, blank=True, default="Fresh groceries, fair prices")
    phone = models.CharField(max_length=40, blank=True)
    email = models.CharField(max_length=120, blank=True)
    address = models.CharField(max_length=250, blank=True)
    gstin = models.CharField(max_length=30, blank=True)
    logo = models.ImageField(upload_to="shop/", null=True, blank=True)
    footer_note = models.CharField(max_length=200, blank=True, default="Thank you! Visit again.")
    paper_width = models.PositiveSmallIntegerField(default=80)  # thermal paper: 58 or 80 mm

    @classmethod
    def get(cls):
        return cls.objects.get_or_create(pk=1)[0]
