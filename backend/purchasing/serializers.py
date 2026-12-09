from decimal import Decimal

from rest_framework import serializers

from catalog.units import fmt_qty, plain
from .models import Purchase, PurchaseItem, Vendor, VendorPayment


class VendorSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.category_name", read_only=True, default="")
    total_purchased = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    total_paid = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    balance = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)

    class Meta:
        model = Vendor
        fields = ["id", "name", "phone", "address", "category", "category_name",
                  "total_purchased", "total_paid", "balance"]


class PurchaseItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.product_name", read_only=True)
    unit = serializers.CharField(source="product.unit", read_only=True)
    line_total = serializers.SerializerMethodField()
    qty_text = serializers.SerializerMethodField()

    class Meta:
        model = PurchaseItem
        fields = ["id", "product", "product_name", "unit", "pack", "pack_label", "quantity", "qty_text", "unit_cost", "line_total",
                  "expiry_date", "alert_days"]

    def get_line_total(self, o):
        return (o.quantity * o.unit_cost).quantize(Decimal("0.01"))

    def get_qty_text(self, o):
        if o.pack_label:
            return f"{plain(o.quantity)} × {o.pack_label}"
        return f"{fmt_qty(o.quantity, o.product.unit)} loose" if o.product.unit != "piece" else f"{plain(o.quantity)} loose"


class PurchaseSerializer(serializers.ModelSerializer):
    vendor_name = serializers.CharField(source="vendor.name", read_only=True)
    items = PurchaseItemSerializer(many=True, read_only=True)
    paid_amount = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    balance = serializers.SerializerMethodField()

    class Meta:
        model = Purchase
        fields = ["id", "vendor", "vendor_name", "total_amount", "paid_amount", "balance", "note", "created_at", "items"]

    def get_balance(self, o):
        return o.total_amount - o.paid_amount


class VendorPaymentSerializer(serializers.ModelSerializer):
    by = serializers.CharField(source="created_by.username", default="system", read_only=True)

    class Meta:
        model = VendorPayment
        fields = ["id", "purchase", "amount", "payment_method", "note", "by", "created_at"]
