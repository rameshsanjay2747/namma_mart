from django.conf import settings
from django.core.mail import send_mail
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Send a test email to check your .env email settings:  python manage.py test_email you@gmail.com"

    def add_arguments(self, parser):
        parser.add_argument("to")

    def handle(self, *a, to, **kw):
        backend = settings.EMAIL_BACKEND.rsplit(".", 2)[-2]
        self.stdout.write(f"Email mode: {backend}  | from: {settings.DEFAULT_FROM_EMAIL}  | user: {settings.EMAIL_HOST_USER or '(none)'}")
        if backend == "console":
            self.stdout.write(self.style.WARNING("EMAIL_HOST_USER / EMAIL_HOST_PASSWORD are empty in backend/.env, so emails are only PRINTED below, not sent."))
        try:
            send_mail("Namma Mart test email", "If you can read this in your inbox, OTP emails will work.", settings.DEFAULT_FROM_EMAIL, [to], fail_silently=False)
        except Exception as e:
            self.stderr.write(self.style.ERROR(f"FAILED: {type(e).__name__}: {e}"))
            if "Authentication" in str(e) or "535" in str(e):
                self.stderr.write("Gmail rejected the login. Use a 16-letter App Password (not your normal password) and turn on 2-step verification.")
            return
        self.stdout.write(self.style.SUCCESS(f"Sent. Check the inbox (and spam) of {to}"))
