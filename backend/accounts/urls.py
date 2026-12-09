from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import CustomerLoginView, RegisterView, ResendOTPView, VerifyEmailView, VerifyLinkView, CustomerViewSet, OnlineCustomerViewSet, MeView, StaffLoginView, StaffViewSet

router = DefaultRouter()
router.register("staff", StaffViewSet, basename="staff")
router.register("customers", CustomerViewSet, basename="customers")
router.register("online-customers", OnlineCustomerViewSet, basename="online-customers")

urlpatterns = [
    path("staff-login/", StaffLoginView.as_view()),
    path("me/", MeView.as_view()),
    path("register/", RegisterView.as_view()),
    path("verify-email/", VerifyEmailView.as_view()),
    path("resend-otp/", ResendOTPView.as_view()),
    path("verify-link/", VerifyLinkView.as_view()),
    path("customer-login/", CustomerLoginView.as_view()),
]
resource_urls = router.urls  # mounted at /api/staff/ and /api/customers/
