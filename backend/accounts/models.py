from django.contrib.auth.models import AbstractUser, UserManager
from django.db import models


class AppUserManager(UserManager):
    """createsuperuser now makes a real app admin (role=admin)."""
    def create_superuser(self, username, email=None, password=None, **extra):
        extra.setdefault("role", "admin")
        return super().create_superuser(username, email, password, **extra)


class User(AbstractUser):
    objects = AppUserManager()
    ROLES = [("admin", "Admin"), ("staff", "Staff"), ("customer", "Customer")]
    email = models.EmailField(unique=True, null=True, blank=True)  # optional for admin/staff
    REQUIRED_FIELDS = []  # createsuperuser asks only username + password
    role = models.CharField(max_length=10, choices=ROLES, default="customer")
    phone = models.CharField(max_length=15, blank=True)
    STAFF_ROLES = [("cashier", "Cashier"), ("delivery", "Online delivery")]
    staff_role = models.CharField(max_length=10, choices=STAFF_ROLES, blank=True)  # only used when role == "staff"
    email_verified = models.BooleanField(default=False)  # customers must verify their email (OTP) before they can sign in

    def save(self, *args, **kwargs):
        self.email = self.email or None  # blank email stored as NULL so many users can have none
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.username} ({self.role})"


class Customer(models.Model):
    TYPES = [("online", "Online"), ("offline", "Offline")]
    user = models.OneToOneField(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="login_profile")
    customer_type = models.CharField(max_length=10, choices=TYPES, default="online")
    customer_name = models.CharField(max_length=120)
    phone = models.CharField(max_length=15, blank=True)

    def __str__(self):
        return self.customer_name


class CustomerAddress(models.Model):
    customer = models.ForeignKey(Customer, on_delete=models.CASCADE, related_name="addresses")
    label = models.CharField(max_length=20, blank=True, default="Home")  # Home / Work / Other
    address = models.CharField(max_length=255, blank=True)
    city = models.CharField(max_length=80, blank=True)
    pincode = models.CharField(max_length=10, blank=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)   # map pin (current location)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)


class EmailOTP(models.Model):
    """6-digit code mailed to a new customer. Only a hash is stored."""
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="otps")
    code_hash = models.CharField(max_length=128)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    attempts = models.PositiveSmallIntegerField(default=0)
    used = models.BooleanField(default=False)
