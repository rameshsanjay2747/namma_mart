import json
from datetime import timedelta
from decimal import Decimal as D

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from catalog.models import Category


class IncomeExpense(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user("boss", password="x", role="admin", email_verified=True)
        self.cashier = User.objects.create_user("cash", password="x", role="staff", staff_role="cashier", email_verified=True)
        self.a, self.c = APIClient(), APIClient()
        self.a.force_authenticate(self.admin)
        self.c.force_authenticate(self.cashier)
        cat = Category.objects.create(category_name="Staples")
        exp = (timezone.localdate() + timedelta(days=90)).isoformat()
        self.p = self.a.post("/api/products/", {"product_name": "Sugar", "category": cat.id, "unit": "kg", "price": "50", "mrp": "55", "loose_enabled": "true",
                             "packs": "[]", "opening": json.dumps({"expiry_date": exp, "alert_days": 10, "boxes": [], "loose": 50})}, format="multipart").json()
        self.v = self.a.post("/api/vendors/", {"name": "Murugan", "category": cat.id}, format="json").json()
        self.exp = exp

    def test_summary_adds_sales_stock_payments_and_manual_entries(self):
        bill = lambda q, **k: self.c.post("/api/orders/pos-bill/", {"customer_phone": "9840011111", "payment_method": "cash",
                                          "items": [{"product": self.p["id"], "pack": None, "quantity": q}], **k}, format="json")
        self.assertEqual(bill(4).status_code, 201)                       # 200 received
        self.assertEqual(bill(2, paid=40).status_code, 201)              # 100 bill, only 40 received (rest is kadan)
        self.assertEqual(self.a.post("/api/purchases/", {"vendor": self.v["id"], "paid": 300, "items": [
            {"product": self.p["id"], "pack": None, "quantity": 10, "unit_cost": 40, "expiry_date": self.exp}]}, format="json").status_code, 201)
        today = timezone.localdate().isoformat()
        self.assertEqual(self.a.post("/api/finance/entries/", {"kind": "expense", "category": "Rent", "amount": 5000, "date": today}, format="json").status_code, 201)
        self.assertEqual(self.a.post("/api/finance/entries/", {"kind": "income", "category": "Other income", "amount": 150, "date": today}, format="json").status_code, 201)

        s = self.a.get("/api/finance/summary/").json()
        self.assertEqual(D(str(s["income"])), D("390"))                   # 200 + 40 + 150
        self.assertEqual(D(str(s["expense"])), D("5300"))                 # 300 stock + 5000 rent
        self.assertEqual(D(str(s["profit"])), D("-4910"))
        self.assertEqual(D(str(s["pending_from_customers"])), D("60"))    # 100 - 40 still owed
        self.assertEqual(D(str(s["pending_to_vendors"])), D("100"))       # 400 bought, 300 paid
        parts = {p["name"]: D(str(p["amount"])) for p in s["income_parts"]}
        self.assertEqual(parts["Counter sales"], D("240"))
        self.assertEqual(s["daily"][-1]["date"], today)
        self.assertTrue(any(r["source"] == "Rent" for r in s["statement"]))

    def test_cancelled_orders_and_permissions(self):
        self.assertEqual(self.c.get("/api/finance/summary/").status_code, 403)
        self.assertEqual(self.c.post("/api/finance/entries/", {"kind": "expense", "category": "Rent", "amount": 1}, format="json").status_code, 403)
        bad = self.a.post("/api/finance/entries/", {"kind": "expense", "category": "Rent", "amount": -5}, format="json")
        self.assertEqual(bad.status_code, 400)
        future = (timezone.localdate() + timedelta(days=3)).isoformat()
        self.assertEqual(self.a.post("/api/finance/entries/", {"kind": "expense", "category": "Rent", "amount": 5, "date": future}, format="json").status_code, 400)
        self.assertEqual(self.a.get("/api/finance/summary/?from=2026-12-05&to=2026-12-01").status_code, 400)
