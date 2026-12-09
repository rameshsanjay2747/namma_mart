import re

from django.db import transaction
from django.db.models import Q
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from accounts.models import User
from accounts.models import Customer
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.views import APIView

from accounts.permissions import IsAdminRole, IsCashierOrAdmin, IsDeliveryOrAdmin
from . import services
from .models import Order, ShopProfile
from .serializers import OrderSerializer, ShopProfileSerializer


class OrderViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsDeliveryOrAdmin]
    serializer_class = OrderSerializer

    def get_queryset(self):
        qs = (Order.objects.select_related("customer", "assigned_staff", "payment", "address", "created_by")
              .prefetch_related("items__product", "history__updated_by").order_by("-created_at"))
        p = self.request.query_params
        if getattr(self.request.user, "staff_role", "") == "delivery":      # delivery staff work on online orders only
            qs = qs.filter(order_type="online")
        if p.get("status"):
            qs = qs.filter(status=p["status"])
        if p.get("type"):
            qs = qs.filter(order_type=p["type"])
        if p.get("search"):
            s = p["search"].lstrip("#")
            q = Q(customer__customer_name__icontains=s)
            if s.isdigit():
                q |= Q(id=int(s))
            qs = qs.filter(q)
        return qs

    @action(detail=True, methods=["post"])
    def status(self, request, pk=None):
        order = services.change_status(self.get_object(), request.data.get("status"), request.user)
        return Response(OrderSerializer(self.get_queryset().get(pk=order.pk)).data)

    @action(detail=True, methods=["post"], url_path="receive-payment")
    def receive_payment(self, request, pk=None):
        """Delivery staff or admin types the amount received for this order."""
        order = self.get_object()
        services.record_order_payment(order=order, amount=request.data.get("amount"),
                                      method=request.data.get("payment_method", "cash"), user=request.user)
        return Response(OrderSerializer(self.get_queryset().get(pk=order.pk)).data)

    @action(detail=True, methods=["post"], permission_classes=[IsAdminRole])
    def assign(self, request, pk=None):
        order = self.get_object()
        sid = request.data.get("staff_id")
        if sid in (None, ""):
            order.assigned_staff = None
        else:
            try:
                order.assigned_staff = User.objects.get(pk=sid, role__in=["admin", "staff"], is_active=True)
            except User.DoesNotExist:
                raise ValidationError({"staff_id": "Staff member not found."})
        order.save(update_fields=["assigned_staff"])
        return Response(OrderSerializer(self.get_queryset().get(pk=order.pk)).data)

    @action(detail=False, methods=["post"], url_path="pos-bill", permission_classes=[IsCashierOrAdmin])
    def pos_bill(self, request):
        """Counter billing. Customer mobile number is required, name is optional. `discount` = extra rupees off the bill."""
        d = request.data
        phone = re.sub(r"[\s\-]", "", str(d.get("customer_phone") or ""))
        phone = re.sub(r"^(\+?91)(?=\d{10}$)", "", phone)
        if not re.fullmatch(r"\d{10}", phone):
            raise ValidationError({"customer_phone": "Enter the customer's 10-digit mobile number."})
        method = d.get("payment_method")
        if method not in ("cash", "upi", "card"):
            raise ValidationError({"payment_method": "Choose a payment method."})
        name = (d.get("customer_name") or "").strip()[:120]
        with transaction.atomic():
            return self._bill(request, phone, name, method)

    def _bill(self, request, phone, name, method):
        d = request.data
        customer = Customer.objects.filter(customer_type="offline", phone=phone).first()
        if customer is None:
            customer = Customer.objects.create(customer_type="offline", phone=phone, customer_name=name or "Walk-in customer")
        elif name and customer.customer_name != name:
            customer.customer_name = name
            customer.save(update_fields=["customer_name"])
        order = services.create_order(items=d.get("items", []), order_type="pos", customer=customer, created_by=request.user,
                                      payment_method=method, paid=d.get("paid"), discount=d.get("discount"))
        return Response(OrderSerializer(self.get_queryset().get(pk=order.pk)).data, status=201)



class ShopSettings(APIView):
    """Admin: shop name, logo, contact details and receipt paper size (printed on every bill)."""
    permission_classes = [IsAdminRole]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        return Response(ShopProfileSerializer(ShopProfile.get(), context={"request": request}).data)

    def patch(self, request):
        ser = ShopProfileSerializer(ShopProfile.get(), data=request.data, partial=True, context={"request": request})
        ser.is_valid(raise_exception=True)
        return Response(ShopProfileSerializer(ser.save(), context={"request": request}).data)
