"""Email verification: a 6-digit code, valid for 10 minutes, 5 tries, one new code per 30 seconds."""
import html
import ipaddress
import secrets
from datetime import timedelta
from urllib.parse import quote, urlparse

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.core import signing
from django.core.mail import EmailMultiAlternatives
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from .models import EmailOTP

TTL = timedelta(minutes=settings.OTP_TTL_MINUTES)
MAX_TRIES = 5
COOLDOWN = timedelta(seconds=30)


def shop_name():
    try:
        from sales.models import ShopProfile
        return ShopProfile.get().name
    except Exception:  # tables not ready yet
        return "Namma Mart"


def front_url(request):
    """Where the 'Verify my email' button should open: the address the customer is using right now
    (so a phone on Wi-Fi gets http://192.168.x.x:5173, not localhost), but only for safe addresses."""
    allowed = {urlparse(o).netloc for o in settings.CORS_ALLOWED_ORIGINS} | {urlparse(settings.FRONTEND_URL).netloc}
    cand = ""
    if request is not None:
        cand = str(request.data.get("base_url") or request.headers.get("Origin") or "")
    u = urlparse(cand)
    host = u.hostname or ""
    ok = u.scheme in ("http", "https") and bool(host) and (u.netloc in allowed or host in ("localhost", "127.0.0.1"))
    if not ok and u.scheme in ("http", "https") and host:
        try:
            ok = ipaddress.ip_address(host).is_private  # phone testing over home Wi-Fi
        except ValueError:
            ok = False
    return f"{u.scheme}://{u.netloc}" if ok else settings.FRONTEND_URL.rstrip("/")


def issue_otp(user, force=False, base_url=None):
    """Create a fresh code and email it (6-digit code + one-tap link). Returns False if one was sent less than 30 seconds ago."""
    last = user.otps.order_by("-created_at").first()
    if last and not force and timezone.now() - last.created_at < COOLDOWN:
        return False
    user.otps.filter(used=False).update(used=True)
    code = f"{secrets.randbelow(1_000_000):06d}"
    otp = EmailOTP.objects.create(user=user, code_hash=make_password(code), expires_at=timezone.now() + TTL)
    token = signing.dumps({"u": user.pk, "o": otp.pk}, salt="email-verify")
    link = f"{(base_url or settings.FRONTEND_URL).rstrip('/')}/shop/verify?t={quote(token)}"
    name, mins, who = shop_name(), settings.OTP_TTL_MINUTES, html.escape(user.first_name or "there")
    text = (f"Hi {user.first_name or 'there'},\n\nYour {name} verification code is {code}.\n\n"
            f"On your phone? Just tap this link to verify:\n{link}\n\n"
            f"The code and link are valid for {mins} minutes. If you did not sign up, you can ignore this email.\n\n{name}")
    page = f"""<div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:16px">
<h2 style="margin:0 0 4px;color:#4c1d95">{html.escape(name)}</h2><p style="color:#475569">Hi {who}, confirm your email to start ordering.</p>
<p style="text-align:center;margin:22px 0"><a href="{link}" style="background:#6d28d9;color:#fff;text-decoration:none;font-weight:bold;padding:14px 26px;border-radius:12px;display:inline-block">Verify my email</a></p>
<p style="color:#475569;margin:0 0 6px">Or type this code in the app:</p>
<p style="font-size:32px;font-weight:bold;letter-spacing:8px;text-align:center;margin:0;color:#111827">{code}</p>
<p style="color:#94a3b8;font-size:12px;margin-top:20px">Valid for {mins} minutes. If you did not sign up, ignore this email.</p></div>"""
    msg = EmailMultiAlternatives(f"{code} is your {name} verification code", text, settings.DEFAULT_FROM_EMAIL, [user.email])
    msg.attach_alternative(page, "text/html")
    msg.send(fail_silently=False)
    return True


def verify_link(token):
    """One-tap verification from the email. Returns the user. The link works once, for 10 minutes."""
    try:
        d = signing.loads(token or "", salt="email-verify", max_age=settings.OTP_TTL_MINUTES * 60)
        otp = EmailOTP.objects.select_related("user").get(pk=d["o"], user_id=d["u"])
    except (signing.BadSignature, EmailOTP.DoesNotExist, KeyError, TypeError):
        raise ValidationError({"detail": "This link has expired or was already used. Sign in and we will send a new code."})
    user = otp.user
    if not user.email_verified:
        if otp.used:
            raise ValidationError({"detail": "This link has expired or was already used. Sign in and we will send a new code."})
        otp.used = True
        otp.save(update_fields=["used"])
        user.email_verified = True
        user.save(update_fields=["email_verified"])
    return user


def check_otp(user, code):
    otp = user.otps.filter(used=False).order_by("-created_at").first()
    if not otp or otp.expires_at < timezone.now():
        raise ValidationError({"detail": "This code has expired. Tap “Resend code” to get a new one."})
    if otp.attempts >= MAX_TRIES:
        raise ValidationError({"detail": "Too many wrong tries. Tap “Resend code” to get a new one."})
    otp.attempts += 1
    otp.save(update_fields=["attempts"])
    if not check_password(str(code or "").strip(), otp.code_hash):
        raise ValidationError({"detail": f"That code is not right. {MAX_TRIES - otp.attempts} tries left."})
    otp.used = True
    otp.save(update_fields=["used"])
    user.email_verified = True
    user.save(update_fields=["email_verified"])
