from django.conf import settings
from django.db import models

EXPENSE_CATEGORIES = ["Rent", "Salary", "Electricity", "Transport", "Packaging", "Repairs", "Tea & snacks", "Other"]
INCOME_CATEGORIES = ["Other income", "Commission", "Scrap / empty boxes"]


class LedgerEntry(models.Model):
    """Money in or out that is NOT already recorded elsewhere (rent, salary, electricity, other income).
    Sales money comes from bills, stock money from vendor payments and wholesale clearance, so they are never typed twice."""
    KINDS = [("income", "Income"), ("expense", "Expense")]
    kind = models.CharField(max_length=8, choices=KINDS)
    category = models.CharField(max_length=40)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    date = models.DateField()
    method = models.CharField(max_length=10, default="cash")
    note = models.CharField(max_length=200, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]
