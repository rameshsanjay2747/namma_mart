"""Creating products: packs, and the first stock (with a compulsory expiry date)."""
import json
from decimal import Decimal, InvalidOperation

from rest_framework.exceptions import ValidationError

from . import stock
from .models import ProductPack
from .serializers import PackSerializer
from .units import Q3


def parse_json(v, default):
    """Multipart forms send lists as JSON text; JSON requests send real lists."""
    if v in (None, ""):
        return default
    if isinstance(v, str):
        try:
            return json.loads(v)
        except ValueError:
            raise ValidationError({"detail": "Could not read the form data. Please try again."})
    return v


def dec(v, field, default=None):
    if v in (None, ""):
        return default if default is not None else Decimal("0")
    try:
        d = Decimal(str(v))
    except InvalidOperation:
        raise ValidationError({field: "Enter a valid number."})
    if not d.is_finite() or d < 0:
        raise ValidationError({field: "Enter a valid number."})
    return d.quantize(Q3)


def sync_packs(product, rows):
    """Create / update the packs the admin typed. Packs left out are hidden (old bills keep them)."""
    keep = []
    for row in rows or []:
        inst = product.packs.filter(pk=row.get("id")).first() if row.get("id") else None
        ser = PackSerializer(inst, data=row)
        ser.is_valid(raise_exception=True)
        if product.unit == "piece" and ser.validated_data["size"] != ser.validated_data["size"].to_integral_value():
            raise ValidationError({"size": "Pack size must be a whole number of pieces."})
        keep.append(ser.save(product=product, is_active=True))
    product.packs.exclude(pk__in=[p.pk for p in keep]).update(is_active=False, barcode=None)
    if not product.loose_enabled and not keep:
        raise ValidationError({"detail": "Add at least one pack, or allow loose selling."})
    return keep


def quantity_from(product, lines, loose, lookup):
    """boxes -> base-unit quantity. lines = [{pack|pack_index, count}], loose = amount in the product's unit."""
    total = Decimal("0")
    for ln in lines or []:
        key = ln.get("pack_index") if ln.get("pack_index") is not None else ln.get("pack")
        try:
            pack = lookup(int(key))
            count = int(ln.get("count") or 0)
        except (TypeError, ValueError, KeyError, IndexError):
            raise ValidationError({"detail": "Choose a valid pack."})
        if count < 0:
            raise ValidationError({"detail": "Box count cannot be negative."})
        total += pack.size * count
    loose = dec(loose, "loose")
    if loose and not product.loose_enabled:
        raise ValidationError({"loose": "Loose selling is switched off for this product."})
    return total + loose


def add_opening_stock(product, data, user, lookup, kind="opening"):
    """First stock of a product, or extra stock added outside a vendor purchase. Expiry date is compulsory."""
    data = data or {}
    expiry, alert = stock.check_expiry(data.get("expiry_date"), data.get("alert_days", product.expiry_alert_days))
    qty = quantity_from(product, data.get("boxes"), data.get("loose"), lookup)
    if qty <= 0:
        raise ValidationError({"detail": "Enter how many boxes and/or how much loose stock you have."})
    cost = data.get("unit_cost")
    return stock.add_batch(product, qty, expiry=expiry, alert_days=alert, unit_cost=dec(cost, "unit_cost") if cost not in (None, "") else None,
                           user=user, note="Stock added" if kind == "opening" else "Stock added", kind=kind)
