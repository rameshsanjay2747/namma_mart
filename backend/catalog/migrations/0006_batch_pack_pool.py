"""Loose and each box type become separate stock pools: StockBatch.pack (empty = loose)."""
import django.db.models.deletion
from django.db import migrations, models


def link_packs(apps, schema_editor):
    StockBatch = apps.get_model("catalog", "StockBatch")
    PurchaseItem = apps.get_model("purchasing", "PurchaseItem")
    for b in StockBatch.objects.filter(purchase_item__isnull=False):
        pi = PurchaseItem.objects.filter(pk=b.purchase_item_id).first()
        if pi and pi.pack_id:
            b.pack_id = pi.pack_id
            b.save(update_fields=["pack"])


class Migration(migrations.Migration):
    dependencies = [
        ("catalog", "0005_convert_legacy_data"),
        ("purchasing", "0001_initial"),
    ]
    operations = [
        migrations.AddField("stockbatch", "pack", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="batches", to="catalog.productpack")),
        migrations.RunPython(link_packs, migrations.RunPython.noop),
    ]
