"""Selling Products: stock is only sellable once listed. Existing stock/products are marked as already listed."""
from decimal import Decimal
from django.db import migrations, models
from django.db.models import F


def keep_existing_on_sale(apps, schema_editor):
    apps.get_model("catalog", "StockBatch").objects.update(on_sale=F("remaining"))
    apps.get_model("catalog", "Product").objects.update(is_listed=True)


class Migration(migrations.Migration):
    dependencies = [("catalog", "0006_batch_pack_pool")]
    operations = [
        migrations.AddField("product", "is_listed", models.BooleanField(default=False)),
        migrations.AddField("stockbatch", "on_sale", models.DecimalField(decimal_places=3, default=Decimal("0"), max_digits=12)),
        migrations.AddField("stockbatch", "barcode", models.CharField(blank=True, max_length=50)),
        migrations.AlterField("product", "price", models.DecimalField(decimal_places=2, default=Decimal("0"), max_digits=10)),
        migrations.AlterField("productpack", "price", models.DecimalField(decimal_places=2, default=Decimal("0"), max_digits=10)),
        migrations.RunPython(keep_existing_on_sale, migrations.RunPython.noop),
    ]
