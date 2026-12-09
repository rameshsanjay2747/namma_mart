"""Turns requested lines into priced bill lines. Shared by the counter (POS) and the online shop."""
from decimal import Decimal, InvalidOperation

from rest_framework.exceptions import ValidationError

from catalog.models import Product, ProductPack
from catalog.units import Q2, Q3, fmt_qty


def qty_of(v):
    try:
        d = Decimal(str(v))
    except (InvalidOperation, ValueError, TypeError):
        raise ValidationError({"items": "Enter a valid quantity."})
    if not d.is_finite() or d <= 0:
        raise ValidationError({"items": "Quantity must be more than zero."})
    return d.quantize(Q3)


def check_quantity(product, pack, qty):
    """Packs are counted in whole numbers; loose follows the product's smallest step (0.1 kg)."""
    if pack is not None:
        if qty != qty.to_integral_value():
            raise ValidationError({"items": f"{product.product_name} ({pack.label}): choose a whole number of packs."})
    else:
        step = product.loose_step if product.unit != "piece" else Decimal("1")
        if (qty / step) != (qty / step).to_integral_value():
            raise ValidationError({"items": f"{product.product_name}: loose quantity must be in steps of {fmt_qty(step, product.unit)}."})


def price_lines(items, order_type):
    """items: [{product, pack|None, quantity}] -> merged, validated, priced lines (sorted by product for safe locking)."""
    if not items:
        raise ValidationError({"items": "Add at least one item."})
    want = {}
    for it in items:
        try:
            pid = int(it["product"])
            pack_id = int(it["pack"]) if it.get("pack") not in (None, "", "null") else None
        except (KeyError, TypeError, ValueError):
            raise ValidationError({"items": "Invalid item."})
        key = (pid, pack_id)
        want[key] = want.get(key, Decimal("0")) + qty_of(it.get("quantity"))
    products = {p.id: p for p in Product.objects.filter(id__in={k[0] for k in want}, is_active=True)}
    packs = {p.id: p for p in ProductPack.objects.filter(id__in={k[1] for k in want if k[1]}, is_active=True)}
    lines = []
    for (pid, pack_id), qty in sorted(want.items(), key=lambda kv: (kv[0][0], kv[0][1] or 0)):
        p = products.get(pid)
        if not p:
            raise ValidationError({"items": f"Product {pid} is no longer available."})
        pack = packs.get(pack_id) if pack_id else None
        if pack_id and (not pack or pack.product_id != pid):
            raise ValidationError({"items": f"{p.product_name}: that pack is no longer available."})
        if pack is None and not p.loose_enabled:
            raise ValidationError({"items": f"{p.product_name} is sold in packs only."})
        check_quantity(p, pack, qty)
        src = pack or p
        rate = src.rate_for(order_type)
        mrp = max(src.mrp_value, rate)
        size = pack.size if pack else Decimal("1")
        lines.append({"product": p, "pack": pack, "label": pack.label if pack else "", "qty": qty, "size": size, "base": qty * size,
                      "rate": rate, "mrp": mrp, "amount": (rate * qty).quantize(Q2), "mrp_amount": (mrp * qty).quantize(Q2)})
    return lines
