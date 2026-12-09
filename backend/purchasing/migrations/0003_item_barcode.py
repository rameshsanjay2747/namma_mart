from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("purchasing", "0002_pack_loose_expiry"), ("catalog", "0007_selling_products")]
    operations = [migrations.AddField("purchaseitem", "barcode", models.CharField(blank=True, max_length=50))]
