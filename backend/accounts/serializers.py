from django.db.models import Q
from rest_framework import serializers
from .models import Customer, User


class UserSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=False, min_length=6)
    name = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "name", "username", "first_name", "last_name", "email", "phone", "role", "staff_role", "is_active", "password", "date_joined"]
        read_only_fields = ["role", "date_joined"]
        extra_kwargs = {"email": {"required": False, "allow_null": True, "allow_blank": True}}

    def get_name(self, obj):
        return obj.get_full_name() or obj.username

    def create(self, data):
        pwd = data.pop("password", None)
        if not pwd:
            raise serializers.ValidationError({"password": "Password is required."})
        data["email"] = data.get("email") or None
        if data.get("staff_role") not in ("cashier", "delivery"):
            raise serializers.ValidationError({"staff_role": "Choose a role: Cashier or Online delivery."})
        return User.objects.create_user(role="staff", password=pwd, **data)

    def update(self, inst, data):
        pwd = data.pop("password", None)
        if "staff_role" in data and (inst.role != "staff" or data["staff_role"] not in ("cashier", "delivery")):
            data.pop("staff_role")
        for k, v in data.items():
            setattr(inst, k, v)
        if pwd:
            inst.set_password(pwd)
        inst.save()
        return inst


class CustomerSerializer(serializers.ModelSerializer):
    email = serializers.CharField(source="user.email", default="", read_only=True)
    orders_count = serializers.IntegerField(read_only=True)
    total_spent = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    total_paid = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    balance = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    payment_methods = serializers.SerializerMethodField()
    last_payment = serializers.SerializerMethodField()
    addresses = serializers.SerializerMethodField()

    class Meta:
        model = Customer
        fields = ["id", "customer_name", "phone", "customer_type", "email", "orders_count", "total_spent",
                  "total_paid", "balance", "last_payment", "payment_methods", "addresses"]

    def get_addresses(self, o):
        return [f"{a.address}, {a.city} - {a.pincode}" for a in o.addresses.all()]

    def _methods(self, o):
        """Payment methods this customer has used, most recent first (needs prefetch orders__payment)."""
        seen = []
        for order in sorted(o.orders.all(), key=lambda x: -x.id):
            pay = getattr(order, "payment", None)
            if pay and order.status != "cancelled" and pay.payment_method not in seen:
                seen.append(pay.payment_method)
        return seen

    def get_payment_methods(self, o):
        return self._methods(o)

    def get_last_payment(self, o):
        m = self._methods(o)
        return m[0] if m else None
