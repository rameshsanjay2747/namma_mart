import logging
import re

from django.conf import settings
from django.contrib.auth import authenticate
from decimal import Decimal

from django.db.models import Count, DecimalField, ExpressionWrapper, F, OuterRef, Q, Subquery, Sum
from django.db.models.functions import Coalesce
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from django.db import transaction
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from sales import services as sales_services
from sales.models import Order, Payment, PaymentEntry
from .models import Customer, User
from .otp import check_otp, front_url, issue_otp, verify_link
from .permissions import IsAdminRole, IsCashierOrAdmin
from .serializers import CustomerSerializer, UserSerializer


def token_response(user, status=200):
    refresh = RefreshToken.for_user(user)
    return Response({"access": str(refresh.access_token), "refresh": str(refresh),
                     "user": UserSerializer(user).data | {"role": user.role}}, status=status)


def mail_mode():
    """'terminal' = email login is not set in backend/.env, so codes are only printed in the server terminal."""
    return "terminal" if settings.EMAIL_BACKEND.endswith("console.EmailBackend") else "email"


class RegisterView(APIView):
    """Portal 2: customers sign up here. A 6-digit code is emailed; the account works only after the email is verified."""
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        d = request.data
        name, email, pwd = (d.get("name") or "").strip(), (d.get("email") or "").strip().lower(), d.get("password") or ""
        phone = re.sub(r"\D", "", str(d.get("phone") or ""))[-10:]
        if not name or "@" not in email or len(pwd) < 6:
            return Response({"detail": "Enter your name, a valid email and a password of 6+ characters."}, status=400)
        if phone and len(phone) != 10:
            return Response({"detail": "Enter a 10-digit mobile number or leave it empty."}, status=400)
        user = User.objects.filter(email=email).first()
        if user and (user.email_verified or user.role != "customer"):
            return Response({"detail": "An account with this email already exists. Sign in instead."}, status=400)
        with transaction.atomic():
            if user:  # signed up before but never verified: let them start again with the new details
                user.first_name, user.phone = name, phone
                user.set_password(pwd)
                user.save()
                Customer.objects.filter(user=user).update(customer_name=name, phone=phone)
            else:
                user = User.objects.create_user(username=email, email=email, password=pwd, role="customer", first_name=name, phone=phone)
                Customer.objects.create(user=user, customer_type="online", customer_name=name, phone=phone)
        try:
            issue_otp(user, force=True, base_url=front_url(request))
        except Exception as e:
            logging.getLogger("django.request").exception("Could not send the verification email")
            hint = f" ({type(e).__name__}: {e})" if settings.DEBUG else ""
            return Response({"detail": f"We could not send the verification email. Check the email address and try again.{hint}"}, status=502)
        return Response({"verify_required": True, "email": email, "mail_mode": mail_mode(), "detail": f"We sent a 6-digit code to {email}."}, status=201)


class VerifyEmailView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        user = User.objects.filter(email=(request.data.get("email") or "").strip().lower(), role="customer").first()
        if not user:
            raise ValidationError({"detail": "No account found for this email."})
        if not user.email_verified:
            check_otp(user, request.data.get("otp"))
        return token_response(user)


class VerifyLinkView(APIView):
    """The 'Verify my email' button in the mail lands on /shop/verify?t=..., which calls this and signs the customer in."""
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        return token_response(verify_link(request.data.get("token")))


class ResendOTPView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        user = User.objects.filter(email=(request.data.get("email") or "").strip().lower(), role="customer", email_verified=False).first()
        if user:
            try:
                if not issue_otp(user, base_url=front_url(request)):
                    raise ValidationError({"detail": "Please wait 30 seconds before asking for another code."})
            except ValidationError:
                raise
            except Exception:
                return Response({"detail": "We could not send the email. Please try again."}, status=502)
        return Response({"detail": "If this email is waiting for verification, a new code is on its way."})


class CustomerLoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        email = (request.data.get("email") or "").strip().lower()
        user = authenticate(request, username=email, password=request.data.get("password", ""))
        if not user or user.role != "customer":
            return Response({"detail": "Invalid email or password."}, status=401)
        if not user.email_verified:
            try:
                issue_otp(user, base_url=front_url(request))
            except Exception:
                pass
            return Response({"detail": "Please verify your email first. We sent you a code.", "verify_required": True, "email": email, "mail_mode": mail_mode()}, status=403)
        return token_response(user)


class StaffLoginView(APIView):
    """Portal 1: Admin + Staff share this login (username or email + password)."""
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        ident = (request.data.get("username") or request.data.get("email") or "").strip()
        found = ident and User.objects.filter(Q(username__iexact=ident) | Q(email__iexact=ident)).first()
        user = authenticate(request, username=found.username, password=request.data.get("password", "")) if found else None
        if not user or user.role not in ("admin", "staff"):
            return Response({"detail": "Invalid username or password."}, status=401)
        return token_response(user)


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data | {"role": request.user.role})


class StaffViewSet(viewsets.ModelViewSet):
    """Admin only: manage staff accounts. No hard delete, deactivate with PATCH is_active=false."""
    permission_classes = [IsAdminRole]
    serializer_class = UserSerializer
    http_method_names = ["get", "post", "patch"]
    queryset = User.objects.filter(role__in=["admin", "staff"]).order_by("-date_joined")


DEC = DecimalField(max_digits=14, decimal_places=2)
ZERO = Decimal("0")


def _per_customer(qs, key, agg):
    return Coalesce(Subquery(qs.values(key).annotate(v=agg).values("v"), output_field=DEC), ZERO, output_field=DEC)


class CustomerViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsCashierOrAdmin]
    serializer_class = CustomerSerializer

    def get_queryset(self):
        live = Order.objects.filter(customer=OuterRef("pk")).exclude(status="cancelled")
        paid = Payment.objects.filter(order__customer=OuterRef("pk")).exclude(order__status="cancelled")
        qs = (Customer.objects.select_related("user").prefetch_related("orders__payment", "addresses")
              .annotate(orders_count=Coalesce(Subquery(live.values("customer").annotate(v=Count("id")).values("v")), 0),
                        total_spent=_per_customer(live, "customer", Sum("total_amount")),
                        total_paid=_per_customer(paid, "order__customer", Sum("paid_amount")))
              .annotate(balance=ExpressionWrapper(F("total_spent") - F("total_paid"), output_field=DEC))
              .order_by("-id"))
        p = self.request.query_params
        if p.get("search"):
            s = p["search"]
            qs = qs.filter(Q(customer_name__icontains=s) | Q(phone__icontains=s) | Q(user__email__icontains=s))
        if p.get("type"):
            qs = qs.filter(customer_type=p["type"])
        if p.get("due") == "1":
            qs = qs.filter(balance__gt=0).order_by("-balance")
        return qs

    @action(detail=False, methods=["get"])
    def dues(self, request):
        """Totals for the 'pending balance' header."""
        rows = list(self.get_queryset().filter(balance__gt=0))
        return Response({"customers": len(rows), "total_due": sum((c.balance for c in rows), ZERO)})

    def _ledger(self, c):
        orders = Order.objects.filter(customer=c).exclude(status="cancelled").select_related("payment", "address", "assigned_staff").order_by("-created_at")
        entries = PaymentEntry.objects.filter(order__customer=c).select_related("created_by").order_by("-created_at")[:30]
        return {
            "customer": CustomerSerializer(c).data,
            "orders": [{"id": o.id, "order_type": o.order_type, "created_at": o.created_at, "status": o.status,
                        "total_amount": o.total_amount, "paid_amount": o.payment.paid_amount,
                        "due": o.total_amount - o.payment.paid_amount, "payment_status": o.payment.payment_status,
                        "collect_mode": o.payment.collect_mode, "assigned_staff": o.assigned_staff_id,
                        "assigned_staff_name": (o.assigned_staff.get_full_name() or o.assigned_staff.username) if o.assigned_staff else None,
                        "address": f"{o.address.address}, {o.address.city} - {o.address.pincode}" if o.address else ""}
                       for o in orders],
            "payments": [{"id": e.id, "order": e.order_id, "amount": e.amount, "payment_method": e.payment_method,
                          "by": e.created_by.username if e.created_by else "system", "created_at": e.created_at} for e in entries],
        }

    @action(detail=True, methods=["get"])
    def ledger(self, request, pk=None):
        return Response(self._ledger(self.get_object()))

    @action(detail=True, methods=["post"], url_path="receive-payment")
    def receive_payment(self, request, pk=None):
        c = self.get_object()
        d = request.data
        sales_services.receive_customer_payment(customer=c, amount=d.get("amount"), method=d.get("payment_method", "cash"),
                                                note=(d.get("note") or "")[:200], user=request.user)
        return Response(self._ledger(self.get_queryset().get(pk=pk)))


class OnlineCustomerViewSet(CustomerViewSet):
    """Admin only. Online shoppers: contact, addresses, total purchase, assign delivery staff, collect partial/full."""
    permission_classes = [IsAdminRole]

    def get_queryset(self):
        return super().get_queryset().filter(customer_type="online")

    @action(detail=True, methods=["post"], url_path="assign")
    def assign(self, request, pk=None):
        """Assign one delivery staff member to all of this customer's open online orders."""
        c = self.get_object()
        sid = request.data.get("staff_id")
        staff = None
        if sid not in (None, ""):
            staff = User.objects.filter(pk=sid, role="staff", staff_role="delivery", is_active=True).first()
            if not staff:
                raise ValidationError({"staff_id": "Delivery staff not found."})
        Order.objects.filter(customer=c, order_type="online").exclude(status__in=["delivered", "cancelled"]).update(assigned_staff=staff)
        return Response(self._ledger(self.get_queryset().get(pk=pk)))

    @action(detail=True, methods=["post"], url_path="collect")
    def collect(self, request, pk=None):
        c = self.get_object()
        d = request.data
        sales_services.collect_from_customer(customer=c, mode=d.get("mode"), amount=d.get("amount"),
                                             method=d.get("payment_method", "cash"), note=(d.get("note") or "")[:200], user=request.user)
        return Response(self._ledger(self.get_queryset().get(pk=pk)))
