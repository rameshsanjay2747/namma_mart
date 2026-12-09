"""Buying stock from vendors. Stock goes up through the same InventoryTransaction log as sales."""
from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.db.models import DecimalField, Sum
from django.db.models.functions import Coalesce
from rest_framework.exceptions import ValidationError

from catalog import stock
from catalog.models import Product, ProductPack
from catalog.units import fmt_qty
from .models import Purchase, PurchaseItem, Vendor, VendorPayment

ZERO = Decimal("0")


def money(v, field):
    try:
        d = Decimal(str(v)).quantize(Decimal("0.01"))
    except (InvalidOperation, TypeError, ValueError):
        raise ValidationError({field: "Enter a valid amount."})
    return d


def vendor_balance(vendor):
    bought = vendor.purchases.aggregate(t=Sum("total_amount"))["t"] or ZERO
    paid = vendor.payments.aggregate(t=Sum("amount"))["t"] or ZERO
    return bought - paid


def purchase_balance(purchase):
    return purchase.total_amount - (purchase.payments.aggregate(t=Sum("amount"))["t"] or ZERO)


@transaction.atomic
def create_purchase(*, vendor_id, items, paid=0, payment_method="cash", note="", user=None):
    """items: [{"product": id, "pack": id|None, "quantity": n, "unit_cost": x, "expiry_date": "YYYY-MM-DD", "alert_days": 10}]
    pack empty = loose stock (quantity in kg / L / pieces). Every line becomes a stock batch with its own expiry date."""
    try:
        vendor = Vendor.objects.select_for_update().get(pk=vendor_id, is_active=True)
    except (Vendor.DoesNotExist, TypeError, ValueError):
        raise ValidationError({"vendor": "Choose a vendor."})
    if not items:
        raise ValidationError({"items": "Add at least one product."})

    rows = []
    for it in items:
        try:
            pid = int(it["product"])
            pack_id = int(it["pack"]) if it.get("pack") not in (None, "", "null") else None
            size = Decimal(str(it["pack_size"])).quantize(Decimal("0.001")) if it.get("pack_size") not in (None, "", "null") else None
            q = Decimal(str(it["quantity"])).quantize(Decimal("0.001"))
        except (KeyError, TypeError, ValueError, ArithmeticError):
            raise ValidationError({"items": "Each row needs a product and a quantity."})
        if q <= 0:
            raise ValidationError({"items": "Quantity must be more than zero."})
        if size is not None and size <= 0:
            raise ValidationError({"items": "Pack size must be more than zero."})
        cost = money(it.get("unit_cost"), "items")
        if cost < 0:
            raise ValidationError({"items": "Price cannot be negative."})
        expiry, alert = stock.check_expiry(it.get("expiry_date"), it.get("alert_days"))
        rows.append(dict(pid=pid, pack_id=pack_id, size=size, label=str(it.get("pack_label") or "").strip()[:60], unit=it.get("unit") or "",
                         q=q, cost=cost, expiry=expiry, alert=alert, barcode=str(it.get("barcode") or "").strip()[:50]))

    products = {p.id: p for p in Product.objects.filter(id__in={r["pid"] for r in rows}, is_active=True).select_related("category")}
    packs = {k.id: k for k in ProductPack.objects.filter(id__in={r["pack_id"] for r in rows if r["pack_id"]}, is_active=True)}
    unit_set = {}
    for r in rows:
        p = products.get(r["pid"])
        if not p:
            raise ValidationError({"items": f"Product {r['pid']} not found."})
        if vendor.category_id and p.category_id != vendor.category_id:
            raise ValidationError({"items": f"{vendor.name} supplies {vendor.category.category_name} only. {p.product_name} is a different category."})
        # unit (kg / litre / piece) is chosen at the first purchase and then locked
        u = r["unit"]
        if u and u != p.unit:
            if u not in ("kg", "l", "piece"):
                raise ValidationError({"items": "Choose kg, litre or piece."})
            if p.batches.exists() or unit_set.get(p.id, u) != u:
                raise ValidationError({"items": f"{p.product_name} is already bought in {p.unit}. Use the same unit."})
            p.unit = u
            p.loose_step = Decimal("1") if u == "piece" else Decimal("0.1")
            p.save(update_fields=["unit", "loose_step"])
        unit_set[p.id] = p.unit
        if r["pack_id"]:
            if r["pack_id"] not in packs or packs[r["pack_id"]].product_id != p.id:
                raise ValidationError({"items": f"{p.product_name}: that pack no longer exists."})
            r["pack"] = packs[r["pack_id"]]
        elif r["size"]:  # a pack typed in the purchase row, e.g. "10 kg bag" size 10: reuse same size or create it (price is set later)
            pack = ProductPack.objects.filter(product=p, size=r["size"], is_active=True).first()
            if not pack:
                pack = ProductPack.objects.create(product=p, size=r["size"], label=r["label"] or f"{fmt_qty(r['size'], p.unit)} pack")
            r["pack"] = pack
        else:
            r["pack"] = None
        if r["pack"]:
            if r["q"] != r["q"].to_integral_value():
                raise ValidationError({"items": f"{p.product_name}: packs must be a whole number."})
        elif p.unit == "piece" and r["q"] != r["q"].to_integral_value():
            raise ValidationError({"items": f"{p.product_name}: loose pieces must be a whole number."})

    purchase = Purchase.objects.create(vendor=vendor, created_by=user, note=note[:200])
    total = ZERO
    for r in rows:
        p, pack, q, cost = products[r["pid"]], r["pack"], r["q"], r["cost"]
        size = pack.size if pack else Decimal("1")
        item = PurchaseItem.objects.create(purchase=purchase, product=p, pack=pack, pack_label=pack.label if pack else "", quantity=q,
                                           size=size, unit_cost=cost, expiry_date=r["expiry"], alert_days=r["alert"], barcode=r["barcode"])
        total += (cost * q).quantize(Decimal("0.01"))
        # stock enters inventory but is NOT on sale until the admin lists it in Selling Products
        stock.add_batch(p, q * size, expiry=r["expiry"], pack=pack, alert_days=r["alert"], unit_cost=(cost / size).quantize(Decimal("0.01")), user=user,
                        note=f"Purchase #{purchase.id} from {vendor.name}", kind="purchase", purchase_item=item, barcode=r["barcode"])
    purchase.total_amount = total
    purchase.save(update_fields=["total_amount"])

    paid = money(paid or 0, "paid")
    if paid < 0 or paid > total:
        raise ValidationError({"paid": f"Paid amount must be between 0 and {total}."})
    if paid > 0:
        VendorPayment.objects.create(vendor=vendor, purchase=purchase, created_by=user, amount=paid,
                                     payment_method=payment_method, note="Paid with purchase")
    return purchase


@transaction.atomic
def pay_vendor(*, vendor_id, amount, payment_method="cash", note="", purchase_id=None, user=None):
    vendor = Vendor.objects.select_for_update().get(pk=vendor_id)
    amount = money(amount, "amount")
    if amount <= 0:
        raise ValidationError({"amount": "Amount must be more than zero."})
    purchase = None
    if purchase_id:
        try:
            purchase = Purchase.objects.select_for_update().get(pk=purchase_id, vendor=vendor)
        except (Purchase.DoesNotExist, ValueError):
            raise ValidationError({"purchase": "Purchase not found for this vendor."})
        if amount > purchase_balance(purchase):
            raise ValidationError({"amount": f"Purchase #{purchase.id} balance is only ₹{purchase_balance(purchase)}."})
    balance = vendor_balance(vendor)
    if amount > balance:
        raise ValidationError({"amount": f"You only owe {vendor.name} ₹{balance}."})
    return VendorPayment.objects.create(vendor=vendor, purchase=purchase, created_by=user, amount=amount,
                                        payment_method=payment_method if payment_method in dict(VendorPayment.METHODS) else "cash",
                                        note=note[:200])
