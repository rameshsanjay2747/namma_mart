from rest_framework.permissions import BasePermission


class IsAdminRole(BasePermission):
    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and u.role == "admin")


class IsStaffOrAdmin(BasePermission):
    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and u.role in ("admin", "staff"))


def _staff_with(request, kinds):
    u = request.user
    return bool(u and u.is_authenticated and (u.role == "admin" or (u.role == "staff" and u.staff_role in kinds)))


class IsCashierOrAdmin(BasePermission):
    """POS billing, products/stock view, customers, dashboard."""
    def has_permission(self, request, view):
        return _staff_with(request, ("cashier",))


class IsDeliveryOrAdmin(BasePermission):
    """Online orders and their status updates."""
    def has_permission(self, request, view):
        return _staff_with(request, ("delivery",))
