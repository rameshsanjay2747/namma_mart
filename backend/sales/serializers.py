from decimal import Decimal

from rest_framework import serializers

from catalog.units import fmt_qty, plain
from .models import Order, OrderItem, OrderStatusHistory, ShopProfile


class OrderItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.product_name", read_only=True)
    mrp = serializers.SerializerMethodField()
    amount = serializers.SerializerMethodField()
    saved = serializers.SerializerMethodField()
    qty_text = serializers.SerializerMethodField()
    option = serializers.SerializerMethodField()

    class Meta:
        model = OrderItem
        fields = ["id", "product", "product_name", "pack", "pack_label", "option", "unit", "quantity", "qty_text", "size", "unit_price", "mrp", "amount", "saved"]

    def get_mrp(self, i):
        return max(i.mrp or i.unit_price, i.unit_price)  # old bills have no MRP stored

    def get_amount(self, i):
        return (i.unit_price * i.quantity).quantize(Decimal("0.01"))

    def get_saved(self, i):
        return ((self.get_mrp(i) - i.unit_price) * i.quantity).quantize(Decimal("0.01"))

    def get_option(self, i):
        return i.pack_label or ("Loose" if i.unit else "")

    def get_qty_text(self, i):
        if i.pack_label or not i.unit:
            return plain(i.quantity)  # number of packs
        return fmt_qty(i.quantity, i.unit)


class HistorySerializer(serializers.ModelSerializer):
    by = serializers.CharField(source="updated_by.username", default="system", read_only=True)

    class Meta:
        model = OrderStatusHistory
        fields = ["status", "by", "created_at"]


class OrderSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source="customer.customer_name", read_only=True)
    customer_phone = serializers.CharField(source="customer.phone", read_only=True)
    assigned_staff_name = serializers.SerializerMethodField()
    cashier = serializers.SerializerMethodField()
    payment_method = serializers.CharField(source="payment.payment_method", read_only=True)
    payment_status = serializers.CharField(source="payment.payment_status", read_only=True)
    paid_amount = serializers.DecimalField(source="payment.paid_amount", max_digits=12, decimal_places=2, read_only=True)
    balance_due = serializers.SerializerMethodField()
    items = OrderItemSerializer(many=True, read_only=True)
    history = HistorySerializer(many=True, read_only=True)
    item_count = serializers.SerializerMethodField()
    delivery_address = serializers.SerializerMethodField()
    delivery_lat = serializers.SerializerMethodField()
    delivery_lng = serializers.SerializerMethodField()
    you_saved = serializers.SerializerMethodField()
    collect_mode = serializers.CharField(source="payment.collect_mode", read_only=True)

    class Meta:
        model = Order
        fields = ["id", "customer", "customer_name", "customer_phone", "cashier", "order_type", "status", "mrp_total", "subtotal",
                  "discount_amount", "total_amount", "you_saved", "assigned_staff", "assigned_staff_name", "payment_method",
                  "payment_status", "paid_amount", "balance_due", "collect_mode", "delivery_address", "delivery_lat", "delivery_lng",
                  "item_count", "items", "history", "created_at"]

    def get_assigned_staff_name(self, o):
        return (o.assigned_staff.get_full_name() or o.assigned_staff.username) if o.assigned_staff else None

    def get_cashier(self, o):
        u = o.created_by
        return (u.get_full_name() or u.username) if u and u.role != "customer" else ""

    def get_balance_due(self, o):
        return 0 if o.status == "cancelled" else o.total_amount - o.payment.paid_amount

    def get_delivery_address(self, o):
        a = o.address
        return f"{a.address}, {a.city} - {a.pincode}" if a else ""

    def get_delivery_lat(self, o):
        return o.address.latitude if o.address else None

    def get_delivery_lng(self, o):
        return o.address.longitude if o.address else None

    def get_you_saved(self, o):
        """MRP minus what the customer actually pays (item discounts plus the counter discount)."""
        return max(o.mrp_total - o.total_amount, Decimal("0"))

    def get_item_count(self, o):
        return o.items.count()


class ShopProfileSerializer(serializers.ModelSerializer):
    logo = serializers.ImageField(required=False, allow_null=True)
    remove_logo = serializers.BooleanField(write_only=True, required=False)

    class Meta:
        model = ShopProfile
        fields = ["name", "tagline", "phone", "email", "address", "gstin", "logo", "remove_logo", "footer_note", "paper_width"]

    def validate_paper_width(self, v):
        if v not in (58, 80):
            raise serializers.ValidationError("Choose 58 mm or 80 mm paper.")
        return v

    def update(self, inst, data):
        if data.pop("remove_logo", False):
            data["logo"] = None
        return super().update(inst, data)
