from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("accounts", "0006_verify_existing_users")]

    operations = [
        migrations.AlterField(
            model_name="customeraddress",
            name="address",
            field=models.CharField(max_length=255, blank=True),
        ),
        migrations.AlterField(
            model_name="customeraddress",
            name="city",
            field=models.CharField(max_length=80, blank=True),
        ),
        migrations.AlterField(
            model_name="customeraddress",
            name="pincode",
            field=models.CharField(max_length=10, blank=True),
        ),
    ]
