"""Send mail through Brevo's HTTPS API (port 443). Works even when SMTP ports are blocked. No extra package needed.
Enable by putting BREVO_API_KEY in .env; DEFAULT_FROM_EMAIL must be a sender you verified in Brevo."""
import json
import urllib.error
import urllib.request
from email.utils import parseaddr

from django.conf import settings
from django.core.mail.backends.base import BaseEmailBackend

URL = "https://api.brevo.com/v3/smtp/email"


class BrevoEmailBackend(BaseEmailBackend):
    def send_messages(self, email_messages):
        sent = 0
        for m in email_messages:
            name, addr = parseaddr(m.from_email or settings.DEFAULT_FROM_EMAIL)
            body = {"sender": {"email": addr, **({"name": name} if name else {})},
                    "to": [{"email": t} for t in m.to], "subject": m.subject, "textContent": m.body}
            html = next((c for c, t in getattr(m, "alternatives", []) if t == "text/html"), None)
            if html:
                body["htmlContent"] = html
            req = urllib.request.Request(URL, data=json.dumps(body).encode(), method="POST",
                                         headers={"api-key": settings.BREVO_API_KEY, "content-type": "application/json", "accept": "application/json"})
            try:
                urllib.request.urlopen(req, timeout=15).read()
                sent += 1
            except urllib.error.HTTPError as e:
                if not self.fail_silently:
                    raise RuntimeError(f"Brevo rejected the mail ({e.code}): {e.read().decode()[:300]}") from e
            except Exception:
                if not self.fail_silently:
                    raise
        return sent
