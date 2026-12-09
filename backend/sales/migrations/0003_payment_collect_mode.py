from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('sales', '0002_payment_partial'),
    ]

    operations = [
        migrations.AddField(
            model_name='payment',
            name='collect_mode',
            field=models.CharField(default='full', max_length=10),
        ),
    ]
