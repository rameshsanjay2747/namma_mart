import re
from pathlib import Path

from django.conf import settings
from django.core.mail import get_connection, send_mail
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Easy email setup: asks for your Gmail + App Password, saves them in backend/.env and sends a test email."

    def handle(self, *a, **kw):
        self.stdout.write("\nThis Gmail is the SENDER. Customers will get the OTP in their OWN email address.\n"
                          "You need a Gmail App Password (Google Account > Security > 2-Step Verification ON > App passwords).\n")
        user = input("Your shop Gmail address: ").strip()
        pwd = input("App password (16 letters, spaces ok): ").replace(" ", "").strip()
        test_to = input("Send a test mail to which email (press Enter = same Gmail): ").strip() or user
        env = Path(settings.BASE_DIR) / ".env"
        text = env.read_text(encoding="utf-8") if env.exists() else ""
        for k, v in (("EMAIL_HOST_USER", user), ("EMAIL_HOST_PASSWORD", pwd)):
            line = f"{k}={v}"
            text = re.sub(rf"^{k}=.*$", line, text, flags=re.M) if re.search(rf"^{k}=", text, flags=re.M) else text.rstrip("\n") + f"\n{line}\n"
        env.write_text(text, encoding="utf-8")
        self.stdout.write(f"Saved to {env}")
        conn = get_connection("django.core.mail.backends.smtp.EmailBackend", host=settings.EMAIL_HOST, port=settings.EMAIL_PORT,
                              username=user, password=pwd, use_tls=settings.EMAIL_USE_TLS, timeout=15)
        try:
            send_mail("Namma Mart test email", "Email is working. Customers will now get their OTP in their own inbox.", user, [test_to], connection=conn)
        except Exception as e:
            self.stderr.write(self.style.ERROR(f"FAILED: {type(e).__name__}: {e}"))
            self.stderr.write("Check: (1) 2-Step Verification is ON, (2) you used the 16-letter App Password, not your Gmail password, (3) internet is on.")
            return
        self.stdout.write(self.style.SUCCESS(f"Sent to {test_to}. Now RESTART runserver and sign-up OTPs will reach each customer's own email."))
