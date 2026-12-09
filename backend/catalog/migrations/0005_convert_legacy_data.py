"""Moves a database made before packs / loose / batches / expiry to the new model, keeping every product, bill and stock figure.
  * unit: g -> kg, ml -> l (prices x1000, quantities /1000), packet and anything else -> piece
  * every product that has stock gets one 'opening' batch with no expiry date (add real dates through Purchases or Add stock)
  * old bills keep their lines; their unit is filled in, subtotal = total, no extra discount
"""
from decimal import Decimal

from django.db import migrations
from django.db.models import F

K = Decimal("1000")
Q2, Q3 = Decimal("0.01"), Decimal("0.001")


def forwards(apps, schema_editor):
    Product = apps.get_model("catalog", "Product")
    Batch = apps.get_model("catalog", "StockBatch")
    Order = apps.get_model("sales", "Order")
    OrderItem = apps.get_model("sales", "OrderItem")
    CartItem = apps.get_model("sales", "CartItem")
    PurchaseItem = apps.get_model("purchasing", "PurchaseItem")

    for p in Product.objects.all():
        old = p.unit
        new = {"kg": "kg", "l": "l", "g": "kg", "ml": "l"}.get(old, "piece")
        if old in ("g", "ml"):  # same product, now measured in kg / litres
            p.price = (p.price * K).quantize(Q2)
            if p.online_price is not None:
                p.online_price = (p.online_price * K).quantize(Q2)
            p.stock = (p.stock / K).quantize(Q3)
            p.reorder_level = (p.reorder_level / K).quantize(Q3)
            for Model in (OrderItem, PurchaseItem):
                for it in Model.objects.filter(product=p):
                    it.quantity = (it.quantity / K).quantize(Q3)
                    it.unit_price = (it.unit_price * K).quantize(Q2) if hasattr(it, "unit_price") else it.unit_price
                    if hasattr(it, "unit_cost"):
                        it.unit_cost = (it.unit_cost * K).quantize(Q2)
                    it.save()
            for it in CartItem.objects.filter(product=p):
                it.quantity = (it.quantity / K).quantize(Q3)
                it.save()
        p.unit = new
        p.loose_step = Decimal("1") if new == "piece" else Decimal("0.100")
        p.save()
        OrderItem.objects.filter(product=p).update(unit=new)
        if p.stock > 0:
            Batch.objects.create(product=p, expiry_date=None, alert_days=p.expiry_alert_days, received=p.stock, remaining=p.stock,
                                 note="Opening stock (before expiry tracking)")
    Order.objects.update(subtotal=F("total_amount"), mrp_total=F("total_amount"))


class Migration(migrations.Migration):
    dependencies = [
        ("catalog", "0004_packs_batches_expiry"),
        ("sales", "0004_packs_discount_shop_profile"),
        ("purchasing", "0002_pack_loose_expiry"),
    ]
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
