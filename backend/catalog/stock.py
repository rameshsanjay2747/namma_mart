"""All stock movement lives here: batches, first-expiry-first-out selling, cancel restock, clearance.
Callers wrap these in transaction.atomic(); batch rows are locked so stock can never oversell."""
from datetime import date
from decimal import Decimal

from django.db.models import F, Q, Sum
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from .models import Clearance, InventoryTransaction, Product, StockBatch, ZERO
from .units import Q3, fmt_qty


class InsufficientStock(Exception):
    def __init__(self, available):
        self.available = available


def sync_stock(product_id):
    total = StockBatch.objects.filter(product_id=product_id).aggregate(t=Sum("remaining"))["t"] or ZERO
    Product.objects.filter(pk=product_id).update(stock=Decimal(total).quantize(Q3))


def _log(product_id, qty, kind, user, note):
    InventoryTransaction.objects.create(product_id=product_id, updated_by=user, quantity_changed=qty, transaction_type=kind, note=note[:200])


def add_batch(product, qty, *, expiry, pack=None, alert_days=None, unit_cost=None, user=None, note="", kind="purchase", purchase_item=None, listed=False, barcode=""):
    qty = Decimal(qty).quantize(Q3)
    if qty <= 0:
        raise ValidationError({"detail": "Quantity must be more than zero."})
    b = StockBatch.objects.create(product=product, pack=pack, purchase_item=purchase_item, expiry_date=expiry,
                                  alert_days=product.expiry_alert_days if alert_days is None else alert_days,
                                  received=qty, remaining=qty, on_sale=qty if listed else ZERO, barcode=(barcode or "")[:50], unit_cost=unit_cost, note=note[:200])
    sync_stock(product.pk)
    _log(product.pk, qty, kind, user, note)
    return b


def consume(product, qty, *, pack=None, user=None, note="", kind="sale"):
    """Take qty (base unit) from the batches that expire first. Expired batches are skipped. Returns [(batch, qty)]."""
    qty = Decimal(qty).quantize(Q3)
    today = timezone.localdate()
    pool = StockBatch.objects.select_for_update().filter(product_id=product.pk, on_sale__gt=0)  # only stock listed in Selling Products
    pool = pool.filter(pack=pack) if pack is not None else pool.filter(pack__isnull=True)  # loose and each box type are separate stock
    batches = list(pool.filter(Q(expiry_date__isnull=True) | Q(expiry_date__gte=today))
                   .order_by(F("expiry_date").asc(nulls_last=True), "id"))
    avail = sum((b.on_sale for b in batches), ZERO)
    if avail < qty:
        raise InsufficientStock(avail)
    left, used = qty, []
    for b in batches:
        take = min(b.on_sale, left)
        b.remaining -= take
        b.on_sale -= take
        b.save(update_fields=["remaining", "on_sale"])
        used.append((b, take))
        left -= take
        if left <= 0:
            break
    sync_stock(product.pk)
    _log(product.pk, -qty, kind, user, note)
    return used


def restore(batch_id, qty, *, user=None, note=""):
    """Put cancelled-order stock back into the batch it came from."""
    b = StockBatch.objects.select_for_update().get(pk=batch_id)
    b.remaining += Decimal(qty)
    b.on_sale += Decimal(qty)
    b.save(update_fields=["remaining", "on_sale"])
    sync_stock(b.product_id)
    _log(b.product_id, Decimal(qty), "return", user, note)


def clear_batch(batch_id, *, kind, quantity, amount=0, buyer_name="", buyer_phone="", note="", user=None):
    if kind not in ("wholesale", "writeoff"):
        raise ValidationError({"kind": "Choose wholesale or write-off."})
    try:
        b = StockBatch.objects.select_for_update(of=("self",)).select_related("product").get(pk=batch_id)
        qty = Decimal(str(quantity)).quantize(Q3)
        amt = Decimal(str(amount or 0)).quantize(Decimal("0.01"))
    except (StockBatch.DoesNotExist, ArithmeticError, ValueError, TypeError):
        raise ValidationError({"detail": "Check the batch, quantity and amount."})
    if qty <= 0 or qty > b.remaining:
        raise ValidationError({"quantity": f"Quantity must be between 0 and {fmt_qty(b.remaining, b.product.unit)}."})
    if amt < 0:
        raise ValidationError({"amount": "Amount cannot be negative."})
    if kind == "wholesale" and not buyer_name.strip():
        raise ValidationError({"buyer_name": "Enter the buyer's name."})
    b.remaining -= qty
    b.on_sale = min(b.on_sale, b.remaining)
    b.save(update_fields=["remaining", "on_sale"])
    sync_stock(b.product_id)
    _log(b.product_id, -qty, kind, user, note or (buyer_name if kind == "wholesale" else "Expired / damaged"))
    return Clearance.objects.create(batch=b, kind=kind, quantity=qty, amount=amt if kind == "wholesale" else ZERO,
                                    buyer_name=buyer_name.strip()[:120], buyer_phone=buyer_phone.strip()[:20], note=note[:200], created_by=user)


def parse_date(v, field="expiry_date"):
    if isinstance(v, date):
        return v
    try:
        return date.fromisoformat(str(v)[:10])
    except (TypeError, ValueError):
        raise ValidationError({field: "Expiry date is required (choose a date)."})


def check_expiry(v, alert_days, field="expiry_date"):
    """Expiry is compulsory for every stock entry and must be a future date."""
    d = parse_date(v, field)
    if d <= timezone.localdate():
        raise ValidationError({field: "Expiry date must be after today."})
    try:
        a = int(alert_days if alert_days not in (None, "") else 10)
    except (TypeError, ValueError):
        raise ValidationError({"alert_days": "Alert days must be a whole number."})
    if not 0 <= a <= 365:
        raise ValidationError({"alert_days": "Alert days must be between 0 and 365."})
    return d, a
