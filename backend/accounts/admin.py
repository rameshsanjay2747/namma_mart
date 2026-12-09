from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import Customer, CustomerAddress, User

admin.site.register(User, UserAdmin)
admin.site.register(Customer)
admin.site.register(CustomerAddress)
