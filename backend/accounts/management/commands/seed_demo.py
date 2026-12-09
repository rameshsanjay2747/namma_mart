import random
from datetime import timedelta
from decimal import Decimal as D

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from accounts.models import Customer, CustomerAddress, User
from catalog import stock
from catalog.models import Category, Product, ProductPack, StockBatch
from purchasing.models import Vendor
from sales import services
from sales.models import Order, ShopProfile

# name, unit, loose (mrp, price, online) or None, packs [(label, size, mrp, price, online)], stock, step
# stock = (loose-style amount in the unit). Prices: per ONE unit for loose, per pack for packs.
CATS = {
    "Staples": ("🌾", [
        ("Sugar", "kg", (50, 46, 45), [("1 kg pack", 1, 50, 47, 46), ("5 kg pack", 5, 245, 232, 228)], 60),
        ("Basmati Rice", "kg", (110, 104, 102), [("5 kg bag", 5, 560, 520, 510)], 90),
        ("Toor Dal", "kg", (175, 160, 158), [("1 kg pack", 1, 175, 162, 160)], 40),
        ("Atta", "kg", (52, 48, 47), [("5 kg bag", 5, 260, 245, 240)], 80)]),
    "Oils": ("🫒", [
        ("Coconut Oil", "l", (215, 199, 195), [("500 ml bottle", D("0.5"), 112, 102, 100), ("1 L bottle", 1, 215, 199, 195)], 40),
        ("Sunflower Oil", "l", (160, 148, 145), [("1 L pouch", 1, 160, 148, 145)], 30)]),
    "Dry Fruits": ("🥜", [
        ("Pistachio", "kg", (1500, 1400, 1380), [("100 g pack", D("0.1"), 160, 148, 145), ("1 kg pack", 1, 1500, 1390, 1360)], 12),
        ("Cashew", "kg", (900, 840, 830), [("250 g pack", D("0.25"), 230, 212, 208)], 3)]),
    "Personal Care": ("🧼", [
        ("Lux Soap", "piece", (33, 30, 29), [("Combo of 4", 4, 124, 120, 116)], 60),
        ("Toothpaste", "piece", (95, 88, 86), [], 40)]),
    "Dairy": ("🥛", [
        ("Milk 500 ml", "piece", (30, 28, 28), [], 50),
        ("Curd 500 g", "piece", (35, 32, 32), [], 24),
        ("Paneer 200 g", "piece", (95, 90, 88), [], 0)]),
    "Snacks": ("🍪", [
        ("Good Day Biscuits", "piece", (32, 30, 30), [("Box of 12", 12, 384, 350, 342)], 70),
        ("Potato Chips", "piece", (30, 28, 27), [], 55)]),
    "Fruits & Veg": ("🍎", [
        ("Apple", "kg", (190, 180, 175), [], 25),
        ("Tomato", "kg", (45, 40, 38), [], 30),
        ("Onion", "kg", (40, 35, 34), [], 45),
        ("Banana", "piece", (8, 6, 6), [("Dozen", 12, 90, 72, 70)], 120)]),
}


class Command(BaseCommand):
    help = "Create demo admin, staff, products (packs + loose + expiry) and a week of orders"

    @transaction.atomic
    def handle(self, *a, **kw):
        User.objects.filter(is_superuser=True).update(role="admin")
        admin, _ = User.objects.get_or_create(username="admin", defaults=dict(role="admin", first_name="Admin", is_staff=True, is_superuser=True))
        admin.role = "admin"; admin.set_password("Admin@12345"); admin.save()
        staff, _ = User.objects.get_or_create(username="staff", defaults=dict(role="staff", first_name="Karthik", last_name="S"))
        staff.role = "staff"; staff.staff_role = "cashier"; staff.set_password("Staff@12345"); staff.save()
        rider, _ = User.objects.get_or_create(username="delivery", defaults=dict(role="staff", first_name="Ravi", last_name="D"))
        rider.role = "staff"; rider.staff_role = "delivery"; rider.set_password("Delivery@12345"); rider.save()

        shop = ShopProfile.get()
        if not shop.phone:
            shop.name, shop.phone, shop.address = "Namma Mart", "+91 98400 12345", "12, Anna Nagar Main Road, Chennai - 600040"
            shop.email, shop.gstin = "hello@nammamart.in", "33ABCDE1234F1Z5"
            shop.save()

        if Product.objects.exists():
            return self.stdout.write("Already seeded.")
        random.seed(7)
        today = timezone.localdate()
        n = 0
        for cname, (emoji, prods) in CATS.items():
            cat = Category.objects.create(category_name=cname, emoji=emoji)
            for name, unit, loose, packs, qty in prods:
                mrp, price, online = loose
                p = Product.objects.create(is_listed=True, category=cat, created_by=admin, product_name=name, unit=unit, mrp=mrp, price=price, online_price=online,
                                           loose_step=D("1") if unit == "piece" else D("0.1"), barcode=f"89012{cat.id}{n:04d}",
                                           reorder_level=D("5") if unit != "piece" else D("10"), expiry_alert_days=10)
                n += 1
                for label, size, pm, pp, po in packs:
                    ProductPack.objects.create(product=p, label=label, size=size, mrp=pm, price=pp, online_price=po, barcode=f"89099{n:05d}{int(size * 10)}")
                if qty:
                    # two batches: an older one that expires sooner, and a fresh one
                    soon = random.choice([40, 75, 120]) if cname != "Dairy" else random.choice([5, 9])
                    first = D(round(qty * 0.4)) if unit == "piece" else D(qty) * D("0.4")
                    stock.add_batch(p, first, expiry=today + timedelta(days=soon), alert_days=10, kind="opening", user=admin, listed=True)
                    stock.add_batch(p, D(qty) - first, expiry=today + timedelta(days=soon + random.choice([60, 120, 200])), alert_days=10, kind="opening", user=admin, listed=True)

        # a few things to show on the Expiry alerts page: one inside its alert window, one already expired
        for name, days in (("Curd 500 g", 6), ("Potato Chips", 8)):
            b = StockBatch.objects.filter(product__product_name=name).order_by("expiry_date").first()
            b.expiry_date = today + timedelta(days=days); b.save()
        old = StockBatch.objects.filter(product__product_name="Good Day Biscuits").order_by("expiry_date").first()
        old.expiry_date = today - timedelta(days=2); old.save()

        for nm, ph, cn in (("Sri Murugan Traders", "9841000001", "Staples"), ("Fresh Farms", "9841000002", "Fruits & Veg"),
                           ("Anand Dairy", "9841000003", "Dairy")):
            Vendor.objects.create(name=nm, phone=ph, address="Chennai", category=Category.objects.get(category_name=cn))

        customers = []
        for nm, ph in [("Priya R", "9840011111"), ("Arun Kumar", "9840022222"), ("Meena S", "9840033333"), ("Vignesh", "9840044444")]:
            u = User.objects.create_user(username=f"{nm.split()[0].lower()}@mail.com", email=f"{nm.split()[0].lower()}@mail.com", password="Cust@12345",
                                         role="customer", first_name=nm, email_verified=True)
            c = Customer.objects.create(user=u, customer_type="online", customer_name=nm, phone=ph)
            CustomerAddress.objects.create(customer=c, label="Home", address="12, Anna Nagar", city="Chennai", pincode="600040",
                                           latitude=D("13.085000"), longitude=D("80.210100"))
            customers.append(c)

        # a week of orders
        products = list(Product.objects.prefetch_related("packs"))
        now = timezone.now()
        for _ in range(45):
            kind = random.choice(["online", "pos", "pos"])
            lines = []
            for p in random.sample(products, random.randint(1, 4)):
                packs = list(p.packs.all())
                if packs and random.random() < 0.6:
                    lines.append({"product": p.id, "pack": random.choice(packs).id, "quantity": random.randint(1, 2)})
                elif p.unit == "piece":
                    lines.append({"product": p.id, "pack": None, "quantity": random.randint(1, 3)})
                else:
                    lines.append({"product": p.id, "pack": None, "quantity": random.choice([D("0.5"), D("0.25"), D("1"), D("1.5")])})
            try:
                with transaction.atomic():
                    if kind == "online":
                        c = random.choice(customers)
                        o = services.create_order(items=lines, order_type="online", customer=c, address=c.addresses.first(), created_by=c.user, payment_method="upi")
                        services.change_status(o, random.choice(["pending", "confirmed", "packed", "delivered", "delivered", "cancelled"]), staff)
                    else:
                        o = services.create_order(items=lines, order_type="pos", created_by=staff, discount=random.choice([0, 0, 0, 4, 9]))
            except Exception:
                continue
            Order.objects.filter(pk=o.pk).update(created_at=now - timedelta(days=random.randint(0, 6), hours=random.randint(0, 9)))
        self.stdout.write(self.style.SUCCESS("Seeded. username admin / Admin@12345 , staff / Staff@12345 , delivery / Delivery@12345 , customer priya@mail.com / Cust@12345"))
