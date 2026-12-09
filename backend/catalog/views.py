from datetime import timedelta

from django.db import transaction
from django.db.models import Count, F, Prefetch, Q
from django.utils import timezone
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminRole, IsCashierOrAdmin
from . import services, stock
from .models import Category, Clearance, InventoryTransaction, Product, ProductPack, StockBatch
from .serializers import (CategorySerializer, InventoryTransactionSerializer, ProductSerializer, batch_row, clearance_row)


class CategoryViewSet(viewsets.ModelViewSet):
    serializer_class = CategorySerializer
    pagination_class = None

    def get_queryset(self):
        return Category.objects.annotate(product_count=Count("products", filter=Q(products__is_active=True))).order_by("category_name")

    def get_permissions(self):
        return [IsCashierOrAdmin()] if self.action in ("list", "retrieve") else [IsAdminRole()]

    def perform_destroy(self, obj):
        if obj.products.exists():
            raise ValidationError({"detail": "This category still has products. Remove them first."})
        obj.delete()


def products_qs():
    packs = Prefetch("packs", queryset=ProductPack.objects.filter(is_active=True).order_by("size"))
    return Product.objects.select_related("category").prefetch_related(packs).with_expiry()


class ProductViewSet(viewsets.ModelViewSet):
    serializer_class = ProductSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_permissions(self):
        return [IsCashierOrAdmin()] if self.action in ("list", "retrieve") else [IsAdminRole()]

    def get_queryset(self):
        qs = products_qs().order_by("product_name")
        p = self.request.query_params
        if p.get("active", "1") == "1":
            qs = qs.filter(is_active=True)
        if p.get("search"):
            s = p["search"]
            qs = qs.filter(Q(product_name__icontains=s) | Q(barcode__icontains=s)
                           | Q(id__in=ProductPack.objects.filter(barcode__icontains=s, is_active=True).values("product_id")))
        if p.get("category"):
            qs = qs.filter(category_id=p["category"])
        if p.get("low_stock") == "1":
            qs = qs.filter(is_listed=True, live_qty__lte=F("reorder_level"))
        return qs

    def list(self, request, *a, **kw):
        if request.query_params.get("all") == "1":  # unpaginated, used by dropdowns
            return Response({"results": self.get_serializer(self.filter_queryset(self.get_queryset()), many=True).data})
        return super().list(request, *a, **kw)

    def _fresh(self, pk, status=200):
        return Response(self.get_serializer(self.get_queryset().get(pk=pk)).data, status=status)

    @transaction.atomic
    def create(self, request, *a, **kw):
        ser = self.get_serializer(data=request.data)
        ser.is_valid(raise_exception=True)
        # Product creation defines the catalogue only. Stock can enter inventory
        # exclusively through a completed vendor purchase.
        product = ser.save(created_by=request.user)
        services.sync_packs(product, services.parse_json(request.data.get("packs"), []))
        return self._fresh(product.pk, 201)

    @transaction.atomic
    def update(self, request, *a, **kw):
        inst = self.get_object()
        ser = self.get_serializer(inst, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        product = ser.save()
        if "packs" in request.data:
            services.sync_packs(product, services.parse_json(request.data.get("packs"), []))
        elif not product.loose_enabled and not product.packs.filter(is_active=True).exists():
            raise ValidationError({"detail": "Add at least one pack, or allow loose selling."})
        return self._fresh(product.pk)

    def perform_destroy(self, obj):  # soft delete so order history stays intact
        obj.is_active = False
        obj.save(update_fields=["is_active"])

    @action(detail=True, methods=["post"], url_path="add-stock")
    @transaction.atomic
    def add_stock(self, request, pk=None):
        """Direct stock adjustments are disabled: inventory must originate from a purchase."""
        raise ValidationError({"detail": "Stock can only be added by completing a vendor purchase. Open Purchases and record the supplier bill."})

    @action(detail=True, methods=["get"])
    def batches(self, request, pk=None):
        rows = StockBatch.objects.filter(product_id=pk, remaining__gt=0).select_related("product__category").order_by("expiry_date", "id")
        return Response([batch_row(b, request) for b in rows])


class InventoryTransactionViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsCashierOrAdmin]
    serializer_class = InventoryTransactionSerializer
    queryset = InventoryTransaction.objects.select_related("product", "updated_by").order_by("-created_at")


def alert_batches(today=None, horizon=365):
    """Batches with stock whose alert date has arrived (or whose expiry date has passed), soonest first."""
    today = today or timezone.localdate()
    qs = (StockBatch.objects.filter(remaining__gt=0, expiry_date__isnull=False, expiry_date__lte=today + timedelta(days=horizon))
          .select_related("product__category").order_by("expiry_date", "id"))
    return [b for b in qs if b.alert_date <= today]


class ExpiryList(APIView):
    """GET /api/expiry/?view=alerts (default) | all | history"""
    permission_classes = [IsCashierOrAdmin]

    def get(self, request):
        view = request.query_params.get("view", "alerts")
        if view == "history":
            qs = Clearance.objects.select_related("batch__product", "created_by").order_by("-created_at")[:100]
            return Response([clearance_row(c) for c in qs])
        if view == "all":
            qs = (StockBatch.objects.filter(remaining__gt=0).select_related("product__category", "pack")
                  .order_by(F("expiry_date").asc(nulls_last=True), "id"))
            return Response([batch_row(b, request) for b in qs])
        return Response([batch_row(b, request) for b in alert_batches()])


class ExpiryClear(APIView):
    """Admin sells near-expiry stock to a wholesaler cheaply, or writes it off."""
    permission_classes = [IsAdminRole]

    @transaction.atomic
    def post(self, request, pk):
        d = request.data
        stock.clear_batch(pk, kind=d.get("kind"), quantity=d.get("quantity"), amount=d.get("amount"),
                          buyer_name=d.get("buyer_name") or "", buyer_phone=d.get("buyer_phone") or "", note=d.get("note") or "", user=request.user)
        b = StockBatch.objects.select_related("product__category").get(pk=pk)
        return Response(batch_row(b, request))


class ExpiryUpdate(APIView):
    """Admin: set or correct the expiry date / alert days of a batch (for old stock that has no expiry date yet)."""
    permission_classes = [IsAdminRole]

    def patch(self, request, pk):
        b = StockBatch.objects.select_related("product__category").filter(pk=pk).first()
        if not b:
            raise ValidationError({"detail": "Batch not found."})
        d = request.data
        expiry, alert = stock.check_expiry(d.get("expiry_date"), d.get("alert_days", b.alert_days))
        b.expiry_date, b.alert_days = expiry, alert
        b.save(update_fields=["expiry_date", "alert_days"])
        return Response(batch_row(b, request))
