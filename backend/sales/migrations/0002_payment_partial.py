import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


def backfill(apps, schema_editor):
    """Orders already marked paid keep their money: paid_amount = amount, plus one history entry."""
    Payment = apps.get_model("sales", "Payment")
    Entry = apps.get_model("sales", "PaymentEntry")
    for p in Payment.objects.filter(payment_status="paid"):
        p.paid_amount = p.amount
        p.save(update_fields=["paid_amount"])
        Entry.objects.create(order_id=p.order_id, amount=p.amount, payment_method=p.payment_method, note="Earlier payment")


class Migration(migrations.Migration):

    dependencies = [
        ('sales', '0001_initial'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name='payment',
            name='paid_amount',
            field=models.DecimalField(decimal_places=2, default=0, max_digits=12),
        ),
        migrations.CreateModel(
            name='PaymentEntry',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('amount', models.DecimalField(decimal_places=2, max_digits=12)),
                ('payment_method', models.CharField(default='cash', max_length=20)),
                ('note', models.CharField(blank=True, max_length=200)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('created_by', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='+', to=settings.AUTH_USER_MODEL)),
                ('order', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='payment_entries', to='sales.order')),
            ],
        ),
        migrations.RunPython(backfill, migrations.RunPython.noop),
    ]
