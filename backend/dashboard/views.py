from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, DecimalField, ExpressionWrapper, F, Sum
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsCashierOrAdmin
from catalog.models import Product
from catalog.serializers import batch_row
from catalog.units import fmt_qty
from catalog.views import alert_batches
from sales.models import Order, OrderItem
from sales.serializers import OrderSerializer


def _f(v):
    return float(v or 0)


class SummaryView(APIView):
    permission_classes = [IsCashierOrAdmin]

    def get(self, request):
        today = timezone.localdate()
        valid = Order.objects.exclude(status="cancelled")
        total = lambda qs: _f(qs.aggregate(t=Sum("total_amount"))["t"])

        month = valid.filter(created_at__year=today.year, created_at__month=today.month)
        chart = []
        for i in range(6, -1, -1):
            d = today - timedelta(days=i)
            day = valid.filter(created_at__date=d)
            chart.append({"date": d.strftime("%a"), "online": total(day.filter(order_type="online")),
                          "pos": total(day.filter(order_type="pos"))})

        revenue = ExpressionWrapper(F("quantity") * F("unit_price"), output_field=DecimalField(max_digits=14, decimal_places=2))
        top = (OrderItem.objects.exclude(order__status="cancelled").values("product__product_name")
               .annotate(orders=Count("order", distinct=True), revenue=Sum(revenue)).order_by("-revenue")[:5])
        low_qs = Product.objects.filter(is_active=True).with_expiry().filter(is_listed=True, live_qty__lte=F("reorder_level"))
        low = list(low_qs.order_by("stock")[:8])
        alerts = alert_batches()
        saved = valid.filter(created_at__date=today).aggregate(t=Sum(F("mrp_total") - F("total_amount")))["t"]
        recent = Order.objects.select_related("customer", "payment", "assigned_staff").prefetch_related("items", "history").order_by("-created_at")[:6]

        return Response({
            "today_sales": total(valid.filter(created_at__date=today)),
            "today_orders": valid.filter(created_at__date=today).count(),
            "month_sales": total(month),
            "pending_orders": Order.objects.filter(status="pending").count(),
            "online_total": total(month.filter(order_type="online")),
            "pos_total": total(month.filter(order_type="pos")),
            "low_stock_count": low_qs.count(),
            "savings_today": max(_f(saved), 0),
            "expiry_alert_count": len(alerts),
            "expired_count": sum(1 for b in alerts if b.state() == "expired"),
            "expiry_alerts": [batch_row(b, request) for b in alerts[:8]],
            "chart": chart,
            "top_products": [{"name": t["product__product_name"], "orders": t["orders"], "revenue": _f(t["revenue"])} for t in top],
            "low_stock": [{"id": p.id, "name": p.product_name, "stock": p.sellable, "stock_text": fmt_qty(p.sellable, p.unit),
                           "reorder_text": fmt_qty(p.reorder_level, p.unit)} for p in low],
            "recent_orders": OrderSerializer(recent, many=True).data,
        })
