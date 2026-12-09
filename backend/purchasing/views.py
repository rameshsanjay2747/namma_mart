from decimal import Decimal

from django.db.models import DecimalField, OuterRef, Subquery, Sum
from django.db.models.functions import Coalesce
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from accounts.permissions import IsAdminRole
from . import services
from .models import Purchase, Vendor, VendorPayment
from .serializers import PurchaseSerializer, VendorPaymentSerializer, VendorSerializer

DEC = DecimalField(max_digits=14, decimal_places=2)
ZERO = Decimal("0")


def _sum(model, field):
    sub = model.objects.filter(vendor=OuterRef("pk")).values("vendor").annotate(t=Sum(field)).values("t")
    return Coalesce(Subquery(sub, output_field=DEC), ZERO, output_field=DEC)


def vendors_qs():
    return (Vendor.objects.filter(is_active=True).select_related("category")
            .annotate(total_purchased=_sum(Purchase, "total_amount"), total_paid=_sum(VendorPayment, "amount"))
            .annotate(balance=_sum(Purchase, "total_amount") - _sum(VendorPayment, "amount"))
            .order_by("name"))


class VendorViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAdminRole]
    serializer_class = VendorSerializer
    pagination_class = None

    def get_queryset(self):
        return vendors_qs()

    def perform_destroy(self, obj):  # soft delete so purchase history stays
        obj.is_active = False
        obj.save(update_fields=["is_active"])

    def _fresh(self, pk):
        return Response(VendorSerializer(vendors_qs().get(pk=pk)).data)

    def create(self, request, *a, **kw):
        ser = self.get_serializer(data=request.data)
        ser.is_valid(raise_exception=True)
        return Response(VendorSerializer(vendors_qs().get(pk=ser.save().pk)).data, status=201)

    @action(detail=True, methods=["post"])
    def pay(self, request, pk=None):
        d = request.data
        services.pay_vendor(vendor_id=self.get_object().pk, amount=d.get("amount"), payment_method=d.get("payment_method", "cash"),
                            note=d.get("note", ""), purchase_id=d.get("purchase") or None, user=request.user)
        return self._fresh(pk)

    @action(detail=True, methods=["get"])
    def ledger(self, request, pk=None):
        v = self.get_object()
        purchases = (Purchase.objects.filter(vendor=v).select_related("vendor")
                     .prefetch_related("items__product")
                     .annotate(paid_amount=Coalesce(Sum("payments__amount"), ZERO, output_field=DEC)).order_by("-created_at"))
        payments = VendorPayment.objects.filter(vendor=v).select_related("created_by").order_by("-created_at")
        return Response({"vendor": VendorSerializer(v).data,
                         "purchases": PurchaseSerializer(purchases, many=True).data,
                         "payments": VendorPaymentSerializer(payments, many=True).data})


class PurchaseViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsAdminRole]
    serializer_class = PurchaseSerializer

    def get_queryset(self):
        qs = (Purchase.objects.select_related("vendor").prefetch_related("items__product")
              .annotate(paid_amount=Coalesce(Sum("payments__amount"), ZERO, output_field=DEC)).order_by("-created_at"))
        if self.request.query_params.get("vendor"):
            qs = qs.filter(vendor_id=self.request.query_params["vendor"])
        return qs

    def create(self, request, *a, **kw):
        d = request.data
        p = services.create_purchase(vendor_id=d.get("vendor"), items=d.get("items", []), paid=d.get("paid") or 0,
                                     payment_method=d.get("payment_method", "cash"), note=d.get("note", ""), user=request.user)
        return Response(PurchaseSerializer(self.get_queryset().get(pk=p.pk)).data, status=201)
