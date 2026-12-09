from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.db import models
from django.db.models import DecimalField, Min, Q, Sum, Value
from django.db.models.functions import Coalesce
from django.utils import timezone

D3 = dict(max_digits=12, decimal_places=3)
D2 = dict(max_digits=10, decimal_places=2)
ZERO = Decimal("0")

UNITS = [("kg", "kg"), ("l", "litre"), ("piece", "piece")]


class Category(models.Model):
    category_name = models.CharField(max_length=80, unique=True)
    emoji = models.CharField(max_length=8, blank=True)

    class Meta:
        verbose_name_plural = "categories"

    def __str__(self):
        return self.category_name


class ProductQuerySet(models.QuerySet):
    def with_expiry(self):
        """Adds expired_qty (stock past its expiry date, not sellable) and next_expiry (earliest batch still on the shelf)."""
        today = timezone.localdate()
        live = Q(batches__remaining__gt=0)
        return self.annotate(
            expired_qty=Coalesce(Sum("batches__remaining", filter=live & Q(batches__expiry_date__lt=today)),
                                 Value(ZERO), output_field=DecimalField(**D3)),
            next_expiry=Min("batches__expiry_date", filter=live),
            # stock the admin has put on sale (Selling Products) and that has not expired
            live_qty=Coalesce(Sum("batches__on_sale", filter=live & (Q(batches__expiry_date__isnull=True) | Q(batches__expiry_date__gte=today))),
                              Value(ZERO), output_field=DecimalField(**D3)),
        )


class Product(models.Model):
    """One product, sold as sealed packs (ProductPack: '1 L bottle', 'Combo of 4') and/or loose (any quantity, e.g. 100 ml).
    `stock` is one pool in the base unit (kg / l / piece); packs and loose both draw from it."""
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="products")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    product_name = models.CharField(max_length=160)
    description = models.CharField(max_length=300, blank=True)
    image = models.ImageField(upload_to="products/", null=True, blank=True)
    unit = models.CharField(max_length=10, choices=UNITS, default="piece")
    loose_enabled = models.BooleanField(default=True)
    loose_step = models.DecimalField(default=Decimal("0.100"), **D3)  # smallest loose quantity (0.1 kg = 100 g)
    # prices below are per ONE base unit, used for loose sales
    mrp = models.DecimalField(null=True, blank=True, **D2)  # printed MRP / what other shops charge
    price = models.DecimalField(default=ZERO, **D2)  # set later in Selling Products
    online_price = models.DecimalField(null=True, blank=True, **D2)  # empty = same as price
    is_listed = models.BooleanField(default=False)  # becomes True the first time purchased stock is put on sale
    stock = models.DecimalField(default=ZERO, **D3)  # total on hand = sum of batch.remaining
    barcode = models.CharField(max_length=50, unique=True, null=True, blank=True)
    reorder_level = models.DecimalField(default=Decimal("10"), **D3)
    expiry_alert_days = models.PositiveSmallIntegerField(default=10)
    is_active = models.BooleanField(default=True)

    objects = ProductQuerySet.as_manager()

    @property
    def online_rate(self):
        return self.price if self.online_price is None else self.online_price

    @property
    def mrp_value(self):
        return max(self.mrp or self.price, self.price)

    def rate_for(self, order_type):
        return self.price if order_type == "pos" else self.online_rate

    @property
    def sellable(self):
        """Stock that can still be sold (expired batches are excluded)."""
        if hasattr(self, "live_qty"):
            return self.live_qty
        today = timezone.localdate()
        q = self.batches.filter(on_sale__gt=0).filter(Q(expiry_date__isnull=True) | Q(expiry_date__gte=today))
        return q.aggregate(t=Sum("on_sale"))["t"] or ZERO

    def pool_sellable(self, pack=None):
        """Sellable stock (base unit) of ONE pool: loose (pack=None) or one box type. Expired batches are excluded."""
        today = timezone.localdate()
        q = self.batches.filter(on_sale__gt=0).filter(Q(expiry_date__isnull=True) | Q(expiry_date__gte=today))
        q = q.filter(pack=pack) if pack is not None else q.filter(pack__isnull=True)
        return q.aggregate(t=Sum("on_sale"))["t"] or ZERO

    def __str__(self):
        return self.product_name


class ProductPack(models.Model):
    """A sealed pack / combo / box. size = how much of the base unit is inside (1 L bottle -> 1, combo of 4 soaps -> 4)."""
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="packs")
    label = models.CharField(max_length=60)
    size = models.DecimalField(**D3)
    mrp = models.DecimalField(null=True, blank=True, **D2)
    price = models.DecimalField(default=ZERO, **D2)
    online_price = models.DecimalField(null=True, blank=True, **D2)
    barcode = models.CharField(max_length=50, unique=True, null=True, blank=True)
    is_active = models.BooleanField(default=True)

    @property
    def online_rate(self):
        return self.price if self.online_price is None else self.online_price

    @property
    def mrp_value(self):
        return max(self.mrp or self.price, self.price)

    def rate_for(self, order_type):
        return self.price if order_type == "pos" else self.online_rate

    def __str__(self):
        return f"{self.product.product_name} - {self.label}"


class StockBatch(models.Model):
    """Stock that came in together with one expiry date. Sales use the earliest expiry first (FEFO)."""
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="batches")
    purchase_item = models.ForeignKey("purchasing.PurchaseItem", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    # pack empty = LOOSE pool; pack set = that BOX pool. Loose sales only touch loose batches, box sales only their own box batches.
    pack = models.ForeignKey("catalog.ProductPack", null=True, blank=True, on_delete=models.SET_NULL, related_name="batches")
    expiry_date = models.DateField(null=True, blank=True)  # empty only for stock that existed before expiry tracking
    alert_days = models.PositiveSmallIntegerField(default=10)
    received = models.DecimalField(**D3)
    remaining = models.DecimalField(**D3)  # owned stock
    on_sale = models.DecimalField(default=ZERO, **D3)  # part of remaining that is listed for sale (<= remaining); billing only uses this
    barcode = models.CharField(max_length=50, blank=True)  # typed/scanned at purchase, carried to Selling Products
    unit_cost = models.DecimalField(null=True, blank=True, **D2)  # cost per ONE base unit
    note = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    @property
    def alert_date(self):
        return self.expiry_date - timedelta(days=self.alert_days) if self.expiry_date else None

    def state(self, today=None):
        today = today or timezone.localdate()
        if not self.expiry_date:
            return "none"
        if self.expiry_date < today:
            return "expired"
        return "alert" if self.alert_date <= today else "ok"


class InventoryTransaction(models.Model):
    TYPES = [("sale", "Sale"), ("return", "Cancel restock"), ("adjustment", "Adjustment"), ("purchase", "Purchase"),
             ("opening", "Opening stock"), ("wholesale", "Sold to wholesale"), ("writeoff", "Written off")]
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="transactions")
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    quantity_changed = models.DecimalField(**D3)
    transaction_type = models.CharField(max_length=12, choices=TYPES)
    note = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class Clearance(models.Model):
    """Near-expiry or expired stock that left the shop: sold cheaply to a wholesaler / third party, or thrown away."""
    KINDS = [("wholesale", "Sold to wholesale"), ("writeoff", "Written off")]
    batch = models.ForeignKey(StockBatch, on_delete=models.CASCADE, related_name="clearances")
    kind = models.CharField(max_length=10, choices=KINDS)
    quantity = models.DecimalField(**D3)
    amount = models.DecimalField(default=ZERO, max_digits=12, decimal_places=2)  # money received
    buyer_name = models.CharField(max_length=120, blank=True)
    buyer_phone = models.CharField(max_length=20, blank=True)
    note = models.CharField(max_length=200, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
