from django.db import migrations, models


def existing_staff_are_cashiers(apps, schema_editor):
    User = apps.get_model("accounts", "User")
    User.objects.filter(role="staff", staff_role="").update(staff_role="cashier")


class Migration(migrations.Migration):

    dependencies = [
        ('accounts', '0003_alter_user_email'),
    ]

    operations = [
        migrations.AddField(
            model_name='user',
            name='staff_role',
            field=models.CharField(blank=True, choices=[('cashier', 'Cashier'), ('delivery', 'Online delivery')], max_length=10),
        ),
        migrations.RunPython(existing_staff_are_cashiers, migrations.RunPython.noop),
    ]
