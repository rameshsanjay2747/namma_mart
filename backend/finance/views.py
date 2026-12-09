from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation

from django.db.models import DecimalField, F, Sum
from django.db.models.functions import Coalesce
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminRole
from catalog.models import Clearance
from purchasing.models import Purchase, VendorPayment
from sales.models import Order, PaymentEntry
from .models import EXPENSE_CATEGORIES, INCOME_CATEGORIES, LedgerEntry

ZERO = Decimal("0")


def day_range(request):
    """?from=YYYY-MM-DD&to=YYYY-MM-DD (default: this month so far)."""
    today = timezone.localdate()
    try:
        d1 = date.fromisoformat(request.query_params.get("from") or today.replace(day=1).isoformat())
        d2 = date.fromisoformat(request.query_params.get("to") or today.isoformat())
    except ValueError:
        raise ValidationError({"detail": "Choose valid dates."})
    if d2 < d1 or (d2 - d1).days > 800:
        raise ValidationError({"detail": "The end date must be after the start date (max 2 years)."})
    return d1, d2


def sumq(qs, field="amount"):
    return qs.aggregate(t=Coalesce(Sum(field), ZERO, output_field=DecimalField()))["t"]


class Summary(APIView):
    """Everything that came in and went out between two dates, plus profit and what is still pending."""
    permission_classes = [IsAdminRole]

    def get(self, request):
        d1, d2 = day_range(request)
        tz = timezone.get_current_timezone()
        # money actually received on bills (cancelled orders excluded)
        pays = PaymentEntry.objects.exclude(order__status="cancelled").filter(created_at__date__gte=d1, created_at__date__lte=d2)
        counter, online = sumq(pays.filter(order__order_type="pos")), sumq(pays.filter(order__order_type="online"))
        clear = Clearance.objects.filter(kind="wholesale", created_at__date__gte=d1, created_at__date__lte=d2)
        wholesale = sumq(clear)
        manual = LedgerEntry.objects.filter(date__gte=d1, date__lte=d2)
        other_in = sumq(manual.filter(kind="income"))
        vendor = VendorPayment.objects.filter(created_at__date__gte=d1, created_at__date__lte=d2)
        stock_paid = sumq(vendor)
        other_out = sumq(manual.filter(kind="expense"))

        income = counter + online + wholesale + other_in
        expense = stock_paid + other_out

        by_cat = defaultdict(lambda: ZERO)
        by_cat["Stock purchases (vendors)"] += stock_paid
        for r in manual.filter(kind="expense").values("category").annotate(t=Sum("amount")):
            by_cat[r["category"]] += r["t"]
        inc_cat = defaultdict(lambda: ZERO)
        for r in manual.filter(kind="income").values("category").annotate(t=Sum("amount")):
            inc_cat[r["category"]] += r["t"]

        # per-day series + one merged statement
        days, rows = {}, []
        cur = d1
        while cur <= d2:
            days[cur] = {"date": cur.isoformat(), "income": ZERO, "expense": ZERO}
            cur += timedelta(days=1)

        def add(d, kind, amount, source, text, method="", entry_id=None):
            d = d.astimezone(tz).date() if hasattr(d, "hour") else d
            if d in days:
                days[d][kind] += amount
            rows.append({"date": d.isoformat(), "kind": kind, "source": source, "text": text, "amount": amount, "method": method, "entry_id": entry_id})

        for e in pays.select_related("order__customer"):
            add(e.created_at, "income", e.amount, "Counter bill" if e.order.order_type == "pos" else "Online order", f"Bill #{e.order_id} · {e.order.customer.customer_name}", e.payment_method)
        for c in clear.select_related("batch__product"):
            add(c.created_at, "income", c.amount, "Wholesale (near expiry)", f"{c.batch.product.product_name} → {c.buyer_name}")
        for v in vendor.select_related("vendor"):
            add(v.created_at, "expense", v.amount, "Stock purchase", f"Paid to {v.vendor.name}", v.payment_method)
        for m in manual.select_related("created_by"):
            add(m.date, m.kind, m.amount, m.category, m.note, m.method, m.id)
        rows.sort(key=lambda r: r["date"], reverse=True)

        live = Order.objects.exclude(status="cancelled")
        receivable = sumq(live, "total_amount") - sumq(live, "payment__paid_amount")
        payable = sumq(Purchase.objects.all(), "total_amount") - sumq(VendorPayment.objects.all())
        return Response({
            "from": d1, "to": d2, "income": income, "expense": expense, "profit": income - expense,
            "income_parts": [{"name": "Counter sales", "amount": counter}, {"name": "Online sales", "amount": online},
                             {"name": "Wholesale (near-expiry stock)", "amount": wholesale}] + [{"name": k, "amount": v} for k, v in inc_cat.items()],
            "expense_parts": sorted(({"name": k, "amount": v} for k, v in by_cat.items() if v > 0), key=lambda x: -x["amount"]),
            "daily": list(days.values()), "statement": rows[:300],
            "pending_from_customers": max(receivable, ZERO), "pending_to_vendors": max(payable, ZERO),
            "categories": {"expense": EXPENSE_CATEGORIES, "income": INCOME_CATEGORIES},
        })


class Entries(APIView):
    """POST a manual expense / income. DELETE one that was typed by mistake."""
    permission_classes = [IsAdminRole]

    def post(self, request):
        d = request.data
        kind = d.get("kind")
        if kind not in ("income", "expense"):
            raise ValidationError({"kind": "Choose income or expense."})
        try:
            amount = Decimal(str(d.get("amount"))).quantize(Decimal("0.01"))
            when = date.fromisoformat(str(d.get("date") or timezone.localdate())[:10])
        except (InvalidOperation, ValueError):
            raise ValidationError({"detail": "Enter a valid amount and date."})
        if not amount.is_finite() or amount <= 0:
            raise ValidationError({"amount": "Amount must be more than zero."})
        if when > timezone.localdate():
            raise ValidationError({"date": "The date cannot be in the future."})
        cat = (d.get("category") or "").strip()[:40]
        if not cat:
            raise ValidationError({"category": "Choose a category."})
        e = LedgerEntry.objects.create(kind=kind, category=cat, amount=amount, date=when, method=(d.get("method") or "cash")[:10],
                                       note=(d.get("note") or "")[:200], created_by=request.user)
        return Response({"id": e.id}, status=201)

    def delete(self, request, pk):
        LedgerEntry.objects.filter(pk=pk).delete()
        return Response(status=204)
