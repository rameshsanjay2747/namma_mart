from django.db import migrations


def verify_existing(apps, schema_editor):
    """Everyone who signed up before email verification existed keeps working."""
    apps.get_model("accounts", "User").objects.update(email_verified=True)


class Migration(migrations.Migration):
    dependencies = [("accounts", "0005_email_verification_and_map_pin")]
    operations = [migrations.RunPython(verify_existing, migrations.RunPython.noop)]
