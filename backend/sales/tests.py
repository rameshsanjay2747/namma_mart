"""End-to-end checks of the new features. Run:  python manage.py test"""
import json
import re
from datetime import timedelta
from decimal import Decimal as D

from django.core import mail
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import Customer, CustomerAddress, User
from catalog.models import Category, Product, ProductPack, StockBatch
from sales.models import Order

TODAY = lambda: timezone.localdate()
day = lambda n: (TODAY() + timedelta(days=n)).isoformat()


def client_for(user):
    c = APIClient()
    c.force_authenticate(user)
    return c


class Base(TestCase):
    def setUp(self):
        self.admin = User.objects.create_user("boss", password="x", role="admin", email_verified=True)
        self.cashier = User.objects.create_user("cash", password="x", role="staff", staff_role="cashier", email_verified=True)
        self.a, self.c = client_for(self.admin), client_for(self.cashier)
        self.cat = Category.objects.create(category_name="Staples", emoji="🌾")

    def make_product(self, name="Soap", unit="piece", price="30", mrp="33", packs=None, qty=None, loose=True, expiry=None, **extra):
        body = {"product_name": name, "category": self.cat.id, "unit": unit, "price": price, "mrp": mrp, "loose_enabled": loose,
                "packs": json.dumps(packs if packs is not None else []),
                "opening": json.dumps(qty if qty is not None else {"expiry_date": expiry or day(60), "alert_days": 10, "boxes": [], "loose": 10}), **extra}
        return self.a.post("/api/products/", body, format="multipart")


class ProductAndStock(Base):
    def test_expiry_is_compulsory_when_adding_a_product(self):
        r = self.make_product(qty={"expiry_date": "", "boxes": [], "loose": 5})
        self.assertEqual(r.status_code, 400)
        self.assertIn("expiry_date", r.json())
        r = self.make_product(expiry=day(-1))
        self.assertEqual(r.status_code, 400)
        self.assertFalse(Product.objects.exists())

    def test_box_and_loose_in_one_product(self):
        """Oil: add 3 x 1 L bottles AND 100 ml loose in one go."""
        r = self.make_product("Oil", "l", "199", "215", packs=[{"label": "1 L bottle", "size": "1", "mrp": "215", "price": "199"}],
                              qty={"expiry_date": day(90), "alert_days": 10, "boxes": [{"pack_index": 0, "count": 3}], "loose": 0.1})
        self.assertEqual(r.status_code, 201, r.content)
        d = r.json()
        self.assertEqual(D(d["stock"]), D("3.1"))
        self.assertEqual(d["stock_text"], "3.1 L")
        self.assertEqual(len(d["packs"]), 1)

    def test_price_cannot_exceed_mrp(self):
        r = self.make_product(price="40", mrp="33")
        self.assertEqual(r.status_code, 400)

    def test_loose_off_needs_a_pack(self):
        r = self.make_product(loose=False, packs=[], qty={"expiry_date": day(30), "boxes": [], "loose": 0})
        self.assertEqual(r.status_code, 400)


class Billing(Base):
    def setUp(self):
        super().setUp()
        r = self.make_product("Soap", "piece", "30", "33", packs=[{"label": "Combo of 4", "size": "4", "mrp": "124", "price": "120"}],
                              qty={"expiry_date": day(60), "alert_days": 10, "boxes": [{"pack_index": 0, "count": 5}], "loose": 6})
        self.soap = r.json()
        r = self.make_product("Sugar", "kg", "46", "50", qty={"expiry_date": day(90), "alert_days": 10, "boxes": [], "loose": 20})
        self.sugar = r.json()

    def bill(self, items, **kw):
        return self.c.post("/api/orders/pos-bill/", {"customer_phone": "9840011111", "payment_method": "cash", "items": items, **kw}, format="json")

    def test_mrp_savings_and_counter_discount(self):
        # combo 120 (MRP 124) + half kg sugar 23 (MRP 25) = 143, MRP 149. Customer asks for 140 -> discount 3
        r = self.bill([{"product": self.soap["id"], "pack": self.soap["packs"][0]["id"], "quantity": 1},
                       {"product": self.sugar["id"], "pack": None, "quantity": "0.5"}], discount=3)
        self.assertEqual(r.status_code, 201, r.content)
        o = r.json()
        self.assertEqual((D(o["subtotal"]), D(o["discount_amount"]), D(o["total_amount"]), D(o["mrp_total"])), (D("143"), D("3"), D("140"), D("149")))
        self.assertEqual(D(o["you_saved"]), D("9"))  # MRP 149 -> paid 140
        self.assertEqual(D(o["paid_amount"]), D("140"))
        names = {i["product_name"]: i for i in o["items"]}
        self.assertEqual(names["Soap"]["pack_label"], "Combo of 4")
        self.assertEqual(names["Sugar"]["qty_text"], "500 g")
        self.assertEqual(D(names["Sugar"]["amount"]), D("23"))

    def test_639_rounded_to_600(self):
        """Regular customer: bill is 639.40, he asks for 600 -> discount 39.40 is printed on the bill."""
        r = self.bill([{"product": self.sugar["id"], "pack": None, "quantity": "13.9"}], discount="39.40")
        self.assertEqual(r.status_code, 201, r.content)
        o = r.json()
        self.assertEqual((D(o["subtotal"]), D(o["discount_amount"]), D(o["total_amount"])), (D("639.40"), D("39.40"), D("600")))
        self.assertEqual(D(o["you_saved"]), D("95")) if False else self.assertEqual(D(o["you_saved"]), D("695") - D("600"))  # MRP 50 x 13.9
        bad = self.bill([{"product": self.sugar["id"], "pack": None, "quantity": 1}], discount=99)
        self.assertEqual(bad.status_code, 400)

    def test_box_and_loose_share_one_stock_and_cancel_restores(self):
        pid, kid = self.soap["id"], self.soap["packs"][0]["id"]
        self.assertEqual(Product.objects.get(pk=pid).stock, D("26"))  # 5 combos x 4 + 6 loose
        r = self.bill([{"product": pid, "pack": kid, "quantity": 2}, {"product": pid, "pack": None, "quantity": 3}])
        self.assertEqual(r.status_code, 201)
        self.assertEqual(Product.objects.get(pk=pid).stock, D("15"))  # 26 - 8 - 3
        oid = r.json()["id"]
        from sales import services
        services.change_status(Order.objects.get(pk=oid), "cancelled", self.admin) if False else None
        a = self.a.post(f"/api/orders/{oid}/status/", {"status": "cancelled"}, format="json")
        self.assertEqual(a.status_code, 400)  # counter bills are already delivered
        # online order cancel restores stock
        cust = self.customer_with_address()
        o = services.create_order(items=[{"product": pid, "pack": kid, "quantity": 2}], order_type="online", customer=cust, address=cust.addresses.first())
        self.assertEqual(Product.objects.get(pk=pid).stock, D("7"))
        services.change_status(o, "cancelled", self.admin)
        self.assertEqual(Product.objects.get(pk=pid).stock, D("15"))

    def customer_with_address(self):
        u = User.objects.create_user("p@x.com", email="p@x.com", password="x", role="customer", email_verified=True)
        c = Customer.objects.create(user=u, customer_type="online", customer_name="P", phone="9000000000")
        CustomerAddress.objects.create(customer=c, address="1 Street", city="Chennai", pincode="600001", latitude=D("13.08"), longitude=D("80.27"))
        return c

    def test_oversell_and_bad_quantity_are_rejected(self):
        r = self.bill([{"product": self.sugar["id"], "pack": None, "quantity": 25}])
        self.assertEqual(r.status_code, 400)
        self.assertIn("only 20 kg left", json.dumps(r.json()))
        self.assertEqual(Product.objects.get(pk=self.sugar["id"]).stock, D("20"))
        r = self.bill([{"product": self.sugar["id"], "pack": None, "quantity": "0.05"}])
        self.assertEqual(r.status_code, 400)  # loose step is 100 g
        r = self.bill([{"product": self.soap["id"], "pack": self.soap["packs"][0]["id"], "quantity": "1.5"}])
        self.assertEqual(r.status_code, 400)  # packs are whole numbers

    def test_first_expiry_first_out_and_expired_stock_not_sold(self):
        pid = self.sugar["id"]
        p = Product.objects.get(pk=pid)
        from catalog import stock
        stock.add_batch(p, D("5"), expiry=TODAY() + timedelta(days=15), alert_days=10)   # expires sooner than the 90-day batch
        old = stock.add_batch(p, D("4"), expiry=TODAY() + timedelta(days=20), alert_days=10)
        StockBatch.objects.filter(pk=old.pk).update(expiry_date=TODAY() - timedelta(days=1))  # now expired
        self.assertEqual(self.bill([{"product": pid, "pack": None, "quantity": 6}]).status_code, 201)
        rem = {b.expiry_date: b.remaining for b in StockBatch.objects.filter(product_id=pid, remaining__gt=0)}
        self.assertEqual(rem[TODAY() + timedelta(days=15)], D("0")) if TODAY() + timedelta(days=15) in rem else None
        sooner = StockBatch.objects.get(product_id=pid, expiry_date=TODAY() + timedelta(days=15))
        self.assertEqual(sooner.remaining, D("0"))                                                  # used first
        self.assertEqual(StockBatch.objects.get(product_id=pid, expiry_date=TODAY() + timedelta(days=90)).remaining, D("19"))
        # 19 fresh + 4 expired on the shelf, only 19 sellable
        d = self.a.get(f"/api/products/{pid}/").json()
        self.assertEqual((D(d["stock"]), D(d["sellable"]), D(d["expired_qty"])), (D("23"), D("19"), D("4")))
        self.assertEqual(self.bill([{"product": pid, "pack": None, "quantity": 20}]).status_code, 400)


class Purchasing(Base):
    def test_purchase_needs_expiry_and_creates_batches(self):
        v = self.a.post("/api/vendors/", {"name": "Murugan", "category": self.cat.id}, format="json").json()
        pid = self.make_product("Pista", "kg", "1400", "1500", packs=[{"label": "1 kg pack", "size": "1", "mrp": "1500", "price": "1390"}]).json()
        pack = pid["packs"][0]["id"]
        rows = [{"product": pid["id"], "pack": pack, "quantity": 4, "unit_cost": 1200, "expiry_date": day(120), "alert_days": 15},
                {"product": pid["id"], "pack": None, "quantity": "0.1", "unit_cost": 120, "expiry_date": day(100), "alert_days": 10}]
        bad = self.a.post("/api/purchases/", {"vendor": v["id"], "items": [{**rows[0], "expiry_date": ""}]}, format="json")
        self.assertEqual(bad.status_code, 400)
        ok = self.a.post("/api/purchases/", {"vendor": v["id"], "items": rows, "paid": 1000}, format="json")
        self.assertEqual(ok.status_code, 201, ok.content)
        self.assertEqual(D(ok.json()["total_amount"]), D("4812"))   # 4 x 1200 + 0.1 x 120
        self.assertEqual(Product.objects.get(pk=pid["id"]).stock, D("14.1"))  # 10 opening + 4 kg + 0.1 kg
        self.assertEqual(StockBatch.objects.filter(product_id=pid["id"]).count(), 3)


class ExpiryAlerts(Base):
    def test_alert_window_dashboard_and_wholesale(self):
        p = self.make_product("Curd", "piece", "30", "32", qty={"expiry_date": day(11), "alert_days": 10, "boxes": [], "loose": 8}).json()
        later = self.make_product("Rice", "kg", "50", "55", qty={"expiry_date": day(200), "alert_days": 10, "boxes": [], "loose": 8}).json()
        # expires in 11 days, alert 10 days before -> not yet
        self.assertEqual(self.a.get("/api/expiry/").json(), [])
        StockBatch.objects.filter(product_id=p["id"]).update(expiry_date=TODAY() + timedelta(days=10))  # alert date = today
        rows = self.a.get("/api/expiry/").json()
        self.assertEqual([r["product_name"] for r in rows], ["Curd"])
        self.assertEqual(rows[0]["state"], "alert")
        self.assertEqual(rows[0]["days_left"], 10)
        dash = self.c.get("/api/dashboard/summary/").json()
        self.assertEqual(dash["expiry_alert_count"], 1)
        bid = rows[0]["id"]
        # cashier cannot clear stock, admin can: sell 6 to a wholesaler cheaply, bin the other 2
        self.assertEqual(self.c.post(f"/api/expiry/{bid}/clear/", {"kind": "writeoff", "quantity": 1}, format="json").status_code, 403)
        self.assertEqual(self.a.post(f"/api/expiry/{bid}/clear/", {"kind": "wholesale", "quantity": 6, "amount": 90}, format="json").status_code, 400)  # buyer name missing
        r = self.a.post(f"/api/expiry/{bid}/clear/", {"kind": "wholesale", "quantity": 6, "amount": 90, "buyer_name": "Raja Traders"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self.a.post(f"/api/expiry/{bid}/clear/", {"kind": "writeoff", "quantity": 2}, format="json").status_code, 200)
        self.assertEqual(self.a.get("/api/expiry/").json(), [])
        hist = self.a.get("/api/expiry/?view=history").json()
        self.assertEqual({h["kind"] for h in hist}, {"wholesale", "writeoff"})
        self.assertEqual(Product.objects.get(pk=p["id"]).stock, D("0"))
        self.assertEqual(Product.objects.get(pk=later["id"]).stock, D("8"))


@override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
class EmailVerification(TestCase):
    def test_otp_flow(self):
        c = APIClient()
        r = c.post("/api/auth/register/", {"name": "Asha", "email": "asha@mail.com", "password": "secret1", "phone": "9840011111"}, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.json()["mail_mode"], "email")                  # tests use a real (in-memory) mail backend
        self.assertEqual(mail.outbox[-1].to, ["asha@mail.com"])           # the code goes to the address that signed up
        self.assertNotIn("access", r.json())                       # no login before verification
        code = re.search(r"code is (\d{6})", mail.outbox[-1].body).group(1)
        r = c.post("/api/auth/customer-login/", {"email": "asha@mail.com", "password": "secret1"}, format="json")
        self.assertEqual(r.status_code, 403)
        self.assertTrue(r.json()["verify_required"])
        wrong = c.post("/api/auth/verify-email/", {"email": "asha@mail.com", "otp": "000000" if code != "000000" else "111111"}, format="json")
        self.assertEqual(wrong.status_code, 400)
        ok = c.post("/api/auth/verify-email/", {"email": "asha@mail.com", "otp": code}, format="json")
        self.assertEqual(ok.status_code, 200)
        self.assertIn("access", ok.json())
        self.assertEqual(c.post("/api/auth/customer-login/", {"email": "asha@mail.com", "password": "secret1"}, format="json").status_code, 200)
        self.assertEqual(c.post("/api/auth/register/", {"name": "A", "email": "asha@mail.com", "password": "secret1"}, format="json").status_code, 400)

    def test_one_tap_link_for_phones(self):
        c = APIClient()
        c.post("/api/auth/register/", {"name": "Mob", "email": "m@mail.com", "password": "secret1", "base_url": "http://192.168.1.7:5173"}, format="json")
        msg = mail.outbox[-1]
        link = re.search(r"(http://192\.168\.1\.7:5173/shop/verify\?t=\S+)", msg.body).group(1)       # button points at the phone's own address
        self.assertIn("Verify my email", msg.alternatives[0][0])
        self.assertIn(link, msg.alternatives[0][0].replace("&amp;", "&"))
        token = link.split("t=")[1]
        from urllib.parse import unquote
        token = unquote(token)
        self.assertEqual(c.post("/api/auth/verify-link/", {"token": "garbage"}, format="json").status_code, 400)
        ok = c.post("/api/auth/verify-link/", {"token": token}, format="json")
        self.assertEqual(ok.status_code, 200, ok.content)
        self.assertIn("access", ok.json())
        self.assertEqual(c.post("/api/auth/verify-link/", {"token": token}, format="json").status_code, 200)  # already verified: harmless
        # an unsafe address in the request is ignored
        c.post("/api/auth/register/", {"name": "X", "email": "x@mail.com", "password": "secret1", "base_url": "https://evil.example.com"}, format="json")
        self.assertNotIn("evil.example.com", mail.outbox[-1].body)

    def test_five_wrong_tries_lock_the_code(self):
        c = APIClient()
        c.post("/api/auth/register/", {"name": "B", "email": "b@mail.com", "password": "secret1"}, format="json")
        code = re.search(r"code is (\d{6})", mail.outbox[-1].body).group(1)
        for _ in range(5):
            c.post("/api/auth/verify-email/", {"email": "b@mail.com", "otp": "999999" if code != "999999" else "888888"}, format="json")
        r = c.post("/api/auth/verify-email/", {"email": "b@mail.com", "otp": code}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("Too many", r.json()["detail"])


class Shop(Base):
    def setUp(self):
        super().setUp()
        self.oil = self.make_product("Oil", "l", "199", "215", online_price="195",
                                     packs=[{"label": "1 L bottle", "size": "1", "mrp": "215", "price": "199", "online_price": "195"}],
                                     reorder_level="1", qty={"expiry_date": day(90), "alert_days": 10, "boxes": [{"pack_index": 0, "count": 3}], "loose": 0.5}).json()
        self.low = self.make_product("Cashew", "kg", "840", "900", reorder_level="5", qty={"expiry_date": day(90), "boxes": [], "loose": 3}).json()
        self.gone = self.make_product("Paneer", "piece", "90", "95", qty={"expiry_date": day(5), "boxes": [], "loose": 2}).json()
        StockBatch.objects.filter(product_id=self.gone["id"]).update(expiry_date=TODAY() - timedelta(days=1))  # expired => not sellable
        u = User.objects.create_user("c@x.com", email="c@x.com", password="x", role="customer", email_verified=True)
        self.cust = Customer.objects.create(user=u, customer_type="online", customer_name="C", phone="9111111111")
        self.addr = CustomerAddress.objects.create(customer=self.cust, address="1 Street", city="Chennai", pincode="600001")
        self.s = client_for(u)

    def test_stock_labels_for_customers(self):
        rows = {p["product_name"]: p for p in APIClient().get("/api/shop/products/").json()["results"]}
        self.assertEqual(rows["Paneer"]["status"], "out")          # shown as "Coming soon"
        self.assertEqual(rows["Cashew"]["status"], "low")
        self.assertEqual(rows["Cashew"]["left_text"], "3 kg")
        self.assertEqual(rows["Oil"]["status"], "in")
        opts = {o["key"]: o for o in rows["Oil"]["options"]}
        self.assertEqual(float(opts["loose"]["price"]), 195.0)         # online price
        self.assertEqual(opts["loose"]["off"], 9)
        self.assertEqual(opts["p%d" % self.oil["packs"][0]["id"]]["max_qty"], 3)   # 3.5 L -> 3 sealed bottles
        self.assertEqual(list(rows)[-1], "Paneer")                  # out of stock last

    def test_cart_checkout_with_loose_and_pack(self):
        pid, kid = self.oil["id"], self.oil["packs"][0]["id"]
        self.assertEqual(self.s.put("/api/shop/cart/", {"product": pid, "pack": kid, "quantity": 2}, format="json").status_code, 200)
        r = self.s.put("/api/shop/cart/", {"product": pid, "pack": None, "quantity": "0.5"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        cart = r.json()
        self.assertEqual(D(cart["total"]), D("487.50"))               # 2 x 195 + 0.5 x 195
        self.assertEqual(D(cart["savings"]), D("50"))                 # MRP 215 vs 195, on 2.5 L
        over = self.s.put("/api/shop/cart/", {"product": pid, "pack": None, "quantity": "1.6"}, format="json")
        self.assertEqual(over.status_code, 400)                       # 2 L in cart + 1.6 > 3.5 available
        r = self.s.post("/api/shop/checkout/", {"address_id": self.addr.id, "payment_method": "cod"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(Product.objects.get(pk=pid).stock, D("1"))
        self.assertEqual(self.s.get("/api/shop/cart/").json()["items"], [])

    def test_address_with_map_pin(self):
        r = self.s.post("/api/shop/addresses/", {"label": "Work", "address": "5 Mount Rd", "city": "Chennai", "pincode": "600002",
                                                 "latitude": "13.0827", "longitude": "80.2707"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(self.s.post("/api/shop/addresses/", {"address": "x", "city": "c", "pincode": "1", "latitude": "99", "longitude": "80"}, format="json").status_code, 400)


class ShopProfile(Base):
    def test_profile_for_receipts(self):
        r = self.a.patch("/api/settings/shop/", {"name": "Anitchi Kadai", "phone": "98400 11111", "paper_width": 58}, format="multipart")
        self.assertEqual(r.status_code, 200, r.content)
        info = APIClient().get("/api/shop/info/").json()
        self.assertEqual((info["name"], info["paper_width"]), ("Anitchi Kadai", 58))
        self.assertEqual(self.a.patch("/api/settings/shop/", {"paper_width": 70}, format="json").status_code, 400)
        self.assertEqual(self.c.patch("/api/settings/shop/", {"name": "x"}, format="json").status_code, 403)
