"""Selling Products: purchased stock is put on sale here, never more than what was purchased.
A purchase batch has `remaining` (owned) and `on_sale` (listed). Billing and the online shop only use on_sale."""
from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminRole
from . import stock
from .models import Product, ProductPack, StockBatch, ZERO
from .units import fmt_qty


def _n(v):
    v = Decimal(v)
    return int(v) if v == v.to_integral_value() else float(v)


def _noun(b):
    return "packets" if b.pack_id else b.product.unit


def row(b):
    p, k = b.product, b.pack
    size = k.size if k else Decimal("1")
    target = k or p
    return {
<<<<<<< HEAD
        "id": b.id, "product": p.id, "product_name": p.product_name, "image": p.image.url if p.image else None, "emoji": p.category.emoji, "category": p.category.category_name, "unit": p.unit,
=======
        "id": b.id, "product": p.id, "product_name": p.product_name, "category": p.category.category_name, "unit": p.unit,
>>>>>>> f241df9a5e14a9258f90a9dc5095e9bb1760d9d7
        "pack": k.id if k else None, "is_pack": bool(k), "pool": k.label if k else f"Loose ({p.unit})", "size": size,
        "received": _n(b.received / size), "remaining": _n(b.remaining / size), "on_sale": _n(b.on_sale / size),
        "can_list": _n((b.remaining - b.on_sale) / size), "per": "packet" if k else p.unit,
        "cost": (b.unit_cost * size) if b.unit_cost is not None else None,  # purchase amount of ONE packet / loose unit
        "expiry_date": b.expiry_date, "alert_days": b.alert_days if b.on_sale else None, "default_alert": p.expiry_alert_days,
        "barcode": b.barcode or target.barcode or "",
        "vendor": b.purchase_item.purchase.vendor.name if b.purchase_item_id else "",
        "purchase_id": b.purchase_item.purchase_id if b.purchase_item_id else None,
        "mrp": target.mrp, "price": target.price, "online_price": target.online_price,
        "low_stock": _n(p.reorder_level), "pool_on_sale": _n(p.pool_sellable(k) / size),
        "is_low": bool(b.on_sale > 0 and p.sellable <= p.reorder_level),  # low stock is per PRODUCT, in its unit (kg / litre / piece), all packs + loose together
        "created_at": b.created_at,
    }


def _qs():
    return (StockBatch.objects.filter(remaining__gt=0).select_related("product__category", "pack", "purchase_item__purchase__vendor")
            .order_by("product__product_name", "expiry_date", "id"))


def _money(v, field, required=True):
    if v in (None, ""):
        if required:
            raise ValidationError({field: "Enter this price."})
        return None
    try:
        d = Decimal(str(v)).quantize(Decimal("0.01"))
    except (InvalidOperation, ValueError):
        raise ValidationError({field: "Enter a valid price."})
    if d <= 0:
        raise ValidationError({field: "Price must be more than zero."})
    return d


def _barcode_free(code, target):
    if Product.objects.filter(barcode=code).exclude(pk=getattr(target, "pk", None) if isinstance(target, Product) else None).exists() or \
       ProductPack.objects.filter(barcode=code).exclude(pk=getattr(target, "pk", None) if isinstance(target, ProductPack) else None).exists():
        raise ValidationError({"barcode": "This barcode is already used by another product or pack."})


class SellingList(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        return Response([row(b) for b in _qs()])


class SellingAdd(APIView):
    """POST {batch, quantity, mrp, price, online_price, expiry_date, alert_days, barcode}"""
    permission_classes = [IsAdminRole]

    @transaction.atomic
    def post(self, request):
        d = request.data
        try:
            b = StockBatch.objects.select_for_update(of=("self",)).select_related("product__category", "pack", "purchase_item__purchase__vendor").get(pk=d.get("batch"))
            qty = Decimal(str(d.get("quantity")))
        except (StockBatch.DoesNotExist, TypeError, ValueError, InvalidOperation):
            raise ValidationError({"detail": "Choose a purchased item and enter a quantity."})
        p, k = b.product, b.pack
        size = k.size if k else Decimal("1")
        if qty <= 0:
            raise ValidationError({"quantity": "Quantity must be more than zero."})
        if (k or p.unit == "piece") and qty != qty.to_integral_value():
            raise ValidationError({"quantity": "Use a whole number." if k else "Pieces must be a whole number."})
        base = (qty * size).quantize(Decimal("0.001"))
        free = b.remaining - b.on_sale
        if base > free:
            recv = _n(b.received / size)
            what = f"{recv} packets of {p.product_name} ({k.label})" if k else f"{fmt_qty(b.received, p.unit)} of {p.product_name} (loose)"
            more = _n(free / size) if k else fmt_qty(free, p.unit)
            raise ValidationError({"quantity": f"You purchased only {what}. You can add {more} more, not {_n(qty) if k else fmt_qty(qty, p.unit)}."})

        mrp, price = _money(d.get("mrp"), "mrp"), _money(d.get("price"), "price")
        online = _money(d.get("online_price"), "online_price", required=False) or price
        if price > mrp or online > mrp:
            raise ValidationError({"price": "Counter / online price cannot be more than the MRP."})
        if d.get("low_stock") in (None, ""):
            raise ValidationError({"low_stock": "Enter the low stock alert quantity."})
        try:
            low = Decimal(str(d.get("low_stock")))
        except InvalidOperation:
            raise ValidationError({"low_stock": "Enter a valid number."})
        if low < 0:
            raise ValidationError({"low_stock": "Low stock cannot be negative."})
        if d.get("alert_days") in (None, ""):
            raise ValidationError({"alert_days": "Enter the default expiry alert (days). It is compulsory."})
        expiry, alert = stock.check_expiry(d.get("expiry_date") or b.expiry_date, d.get("alert_days"))
        code = str(d.get("barcode") or "").strip() or b.barcode or (k.barcode if k else p.barcode) or (f"NM{p.id:04d}P{k.id}" if k else f"NM{p.id:04d}L")
        target = k or p
        if code != (target.barcode or ""):
            _barcode_free(code, target)

        target.mrp, target.price, target.online_price, target.barcode = mrp, price, online, code
        if k:
            target.is_active = True
        target.save()
        b.expiry_date, b.alert_days, b.barcode = expiry, alert, code
        b.on_sale += base
        b.save(update_fields=["expiry_date", "alert_days", "barcode", "on_sale"])
        p.is_listed, p.expiry_alert_days, p.reorder_level = True, alert, low.quantize(Decimal("0.001"))
        if not k:
            p.loose_enabled = True
        p.save(update_fields=["is_listed", "expiry_alert_days", "reorder_level", "loose_enabled"])
        return Response(row(_qs().get(pk=b.pk)), status=201)


class SellingRemove(APIView):
    """POST {batch, quantity}: take quantity off sale (it stays in inventory)."""
    permission_classes = [IsAdminRole]

    @transaction.atomic
    def post(self, request):
        try:
            b = StockBatch.objects.select_for_update(of=("self",)).select_related("product", "pack").get(pk=request.data.get("batch"))
            qty = Decimal(str(request.data.get("quantity")))
        except (StockBatch.DoesNotExist, TypeError, ValueError, InvalidOperation):
            raise ValidationError({"detail": "Choose an item and a quantity."})
        size = b.pack.size if b.pack else Decimal("1")
        base = qty * size
        if qty <= 0 or base > b.on_sale:
            raise ValidationError({"quantity": f"Only {_n(b.on_sale / size)} is on sale."})
        b.on_sale -= base
        b.save(update_fields=["on_sale"])
        return Response(row(_qs().get(pk=b.pk)))


class SellingEdit(APIView):
    """POST {batch, mrp, price, online_price, low_stock, alert_days, expiry_date?, barcode?}: change price / alerts of something already on sale."""
    permission_classes = [IsAdminRole]

    @transaction.atomic
    def post(self, request):
        d = request.data
        try:
            b = StockBatch.objects.select_for_update(of=("self",)).select_related("product__category", "pack", "purchase_item__purchase__vendor").get(pk=d.get("batch"))
        except (StockBatch.DoesNotExist, TypeError, ValueError):
            raise ValidationError({"detail": "Item not found."})
        p, k = b.product, b.pack
        size = k.size if k else Decimal("1")
        target = k or p
        mrp, price = _money(d.get("mrp"), "mrp"), _money(d.get("price"), "price")
        online = _money(d.get("online_price"), "online_price", required=False) or price
        if price > mrp or online > mrp:
            raise ValidationError({"price": "Counter / online price cannot be more than the MRP."})
        if d.get("low_stock") not in (None, ""):
            try:
                low = Decimal(str(d.get("low_stock")))
            except InvalidOperation:
                raise ValidationError({"low_stock": "Enter a valid number."})
            if low < 0:
                raise ValidationError({"low_stock": "Low stock cannot be negative."})
            p.reorder_level = low.quantize(Decimal("0.001"))
        if d.get("alert_days") not in (None, ""):
            expiry, alert = stock.check_expiry(d.get("expiry_date") or b.expiry_date, d.get("alert_days"))
            b.expiry_date, b.alert_days, p.expiry_alert_days = expiry, alert, alert
        code = str(d.get("barcode") or "").strip()
        if code and code != (target.barcode or ""):
            _barcode_free(code, target)
            target.barcode = b.barcode = code
        target.mrp, target.price, target.online_price = mrp, price, online
        target.save()
        b.save()
        p.save()
        return Response(row(_qs().get(pk=b.pk)))
