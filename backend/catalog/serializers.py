from decimal import Decimal

from django.utils import timezone
from rest_framework import serializers

from .models import Category, Clearance, InventoryTransaction, Product, ProductPack, StockBatch
from .units import fmt_qty


def _barcode_taken(code, pack=None, product=None):
    if not code:
        return False
    return (ProductPack.objects.filter(barcode=code).exclude(pk=getattr(pack, "pk", None)).exists()
            or Product.objects.filter(barcode=code).exclude(pk=getattr(product, "pk", None)).exists())


def _check_prices(mrp, price, online):
    if price is not None and price < 0:
        raise serializers.ValidationError({"price": "Price cannot be negative."})
    if mrp is not None:
        for name, v in (("price", price), ("online_price", online)):
            if v is not None and v > mrp:
                raise serializers.ValidationError({name: "Selling price cannot be more than the MRP."})


class CategorySerializer(serializers.ModelSerializer):
    product_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Category
        fields = ["id", "category_name", "emoji", "product_count"]


class PackSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductPack
        fields = ["id", "label", "size", "mrp", "price", "online_price", "barcode", "is_active"]
        extra_kwargs = {"barcode": {"required": False, "allow_null": True, "allow_blank": True}, "is_active": {"read_only": True}}

    def validate_label(self, v):
        if not v.strip():
            raise serializers.ValidationError("Give the pack a name, for example 1 L bottle.")
        return v.strip()

    def validate_size(self, v):
        if v <= 0:
            raise serializers.ValidationError("Pack size must be more than zero.")
        return v

    def validate_barcode(self, v):
        v = (v or "").strip() or None
        if _barcode_taken(v, pack=self.instance):
            raise serializers.ValidationError("This barcode is already used by another product or pack.")
        return v

    def validate(self, d):
        _check_prices(d.get("mrp"), d.get("price"), d.get("online_price"))
        return d


class ProductSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.category_name", read_only=True)
    emoji = serializers.CharField(source="category.emoji", read_only=True)
    packs = PackSerializer(many=True, read_only=True)
    image = serializers.ImageField(required=False, allow_null=True)
    remove_image = serializers.BooleanField(write_only=True, required=False)
    stock = serializers.DecimalField(max_digits=12, decimal_places=3, read_only=True)
    sellable = serializers.SerializerMethodField()
    expired_qty = serializers.SerializerMethodField()
    next_expiry = serializers.SerializerMethodField()
    low_stock = serializers.SerializerMethodField()
    stock_text = serializers.SerializerMethodField()
    sellable_text = serializers.SerializerMethodField()
    loose_available = serializers.SerializerMethodField()
    loose_text = serializers.SerializerMethodField()
    pack_stock = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = ["id", "category", "category_name", "emoji", "product_name", "description", "image", "remove_image", "unit",
                  "loose_enabled", "loose_step", "mrp", "price", "online_price", "barcode", "reorder_level", "expiry_alert_days",
                  "is_active", "is_listed", "packs", "stock", "sellable", "expired_qty", "next_expiry", "low_stock", "stock_text", "sellable_text",
                  "loose_available", "loose_text", "pack_stock"]
        read_only_fields = ["is_active", "is_listed"]  # removing a product is the DELETE call (soft delete)

    def get_loose_available(self, o):
        return o.pool_sellable(None)

    def get_loose_text(self, o):
        return fmt_qty(o.pool_sellable(None), o.unit)

    def get_pack_stock(self, o):
        """{pack_id: boxes available} - each box type is its own stock."""
        return {k.id: int(o.pool_sellable(k) // k.size) for k in o.packs.all()}

    def get_sellable(self, o):
        return o.sellable

    def get_expired_qty(self, o):
        return getattr(o, "expired_qty", Decimal("0"))

    def get_next_expiry(self, o):
        return getattr(o, "next_expiry", None)

    def get_low_stock(self, o):
        return bool(o.is_listed and o.sellable <= o.reorder_level)

    def get_stock_text(self, o):
        return fmt_qty(o.stock, o.unit)

    def get_sellable_text(self, o):
        return fmt_qty(o.sellable, o.unit)

    def validate_barcode(self, v):
        v = (v or "").strip() or None
        if _barcode_taken(v, product=self.instance):
            raise serializers.ValidationError("This barcode is already used by another product or pack.")
        return v

    def validate(self, d):
        g = lambda k: d.get(k, getattr(self.instance, k, None))
        _check_prices(g("mrp"), g("price"), g("online_price"))
        if g("unit") == "piece":
            d["loose_step"] = Decimal("1")
        elif (d.get("loose_step", getattr(self.instance, "loose_step", Decimal("0.1"))) or 0) <= 0:
            raise serializers.ValidationError({"loose_step": "Smallest loose quantity must be more than zero."})
        if (g("expiry_alert_days") or 0) > 365:
            raise serializers.ValidationError({"expiry_alert_days": "Alert days cannot be more than 365."})
        return d

    def update(self, inst, data):
        if data.pop("remove_image", False):
            data["image"] = None
        data.pop("remove_image", None)
        return super().update(inst, data)

    def create(self, data):
        data.pop("remove_image", None)
        return super().create(data)


class InventoryTransactionSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.product_name", read_only=True)
    unit = serializers.CharField(source="product.unit", read_only=True)
    by = serializers.CharField(source="updated_by.username", default="system", read_only=True)

    class Meta:
        model = InventoryTransaction
        fields = ["id", "product", "product_name", "unit", "quantity_changed", "transaction_type", "note", "by", "created_at"]


def batch_row(b, request=None, today=None):
    """One stock batch as the Expiry page and dashboard show it."""
    today = today or timezone.localdate()
    p = b.product
    img = p.image.url if p.image else None
    if img and request:
        img = request.build_absolute_uri(img)
    days = (b.expiry_date - today).days if b.expiry_date else None
    cost = b.unit_cost
    return {
        "id": b.id, "product": p.id, "product_name": p.product_name, "image": img, "emoji": p.category.emoji, "unit": p.unit,
        "remaining": b.remaining, "remaining_text": fmt_qty(b.remaining, p.unit), "received_text": fmt_qty(b.received, p.unit),
        "expiry_date": b.expiry_date, "alert_days": b.alert_days, "alert_date": b.alert_date, "days_left": days,
        "state": b.state(today), "unit_cost": cost, "value": (cost * b.remaining).quantize(Decimal("0.01")) if cost is not None else None,
        "created_at": b.created_at, "pool": b.pack.label if b.pack_id else f"Loose ({p.unit})",
        "purchase_amount": (cost * b.remaining).quantize(Decimal("0.01")) if cost is not None else None,  # what this stock cost us: base for the wholesale return price
    }


def clearance_row(c):
    u = c.batch.product.unit
    return {"id": c.id, "kind": c.kind, "product_name": c.batch.product.product_name, "quantity_text": fmt_qty(c.quantity, u),
            "expiry_date": c.batch.expiry_date, "amount": c.amount, "buyer_name": c.buyer_name, "buyer_phone": c.buyer_phone,
            "note": c.note, "by": c.created_by.username if c.created_by else "system", "created_at": c.created_at}
