from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('catalog', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='product',
            name='unit',
            field=models.CharField(choices=[('kg', 'kg'), ('g', 'gram'), ('l', 'litre'), ('ml', 'ml'), ('packet', 'packet'), ('piece', 'piece')], default='piece', max_length=10),
        ),
    ]
