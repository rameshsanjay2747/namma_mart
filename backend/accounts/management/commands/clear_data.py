from django.core.management.base import BaseCommand
from django.db import transaction

from accounts.models import Customer, User
from catalog.models import Category, Clearance, InventoryTransaction, Product
from purchasing.models import Purchase, Vendor, VendorPayment
from sales.models import Cart, Order

DEMO_CUSTOMERS = ["priya@mail.com", "arun@mail.com", "meena@mail.com", "vignesh@mail.com"]


class Command(BaseCommand):
    help = "Delete demo/sample data (products, categories, orders, vendors, purchases, stock log, demo customers). Admin and staff logins are kept."

    def add_arguments(self, parser):
        parser.add_argument("--all-customers", action="store_true", help="Also delete every customer account")
        parser.add_argument("--yes", action="store_true", help="Skip the confirmation question")

    @transaction.atomic
    def handle(self, *a, **o):
        if not o["yes"] and input("This deletes all products, categories and orders. Type yes to continue: ").strip().lower() != "yes":
            return self.stdout.write("Cancelled.")
        Order.objects.all().delete()              # also removes order items, status history, payments
        Cart.objects.all().delete()
        VendorPayment.objects.all().delete()   # vendors, purchases and payments
        Purchase.objects.all().delete()
        Vendor.objects.all().delete()
        Clearance.objects.all().delete()
        InventoryTransaction.objects.all().delete()
        Product.objects.all().delete()
        Category.objects.all().delete()
        Customer.objects.filter(user__isnull=True).delete()   # walk-in customers
        users = User.objects.filter(role="customer")
        if not o["all_customers"]:
            users = users.filter(email__in=DEMO_CUSTOMERS)
        Customer.objects.filter(user__in=users).delete()
        n = users.count()
        users.delete()
        self.stdout.write(self.style.SUCCESS(f"Cleared. Removed {n} customer account(s). Admin and staff logins are untouched."))
