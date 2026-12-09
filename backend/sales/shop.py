"""Customer-facing API (online shop). Everything under /api/shop/."""
from decimal import Decimal

from django.db.models import Case, Count, F, IntegerField, Prefetch, Q, Value, When
from rest_framework import generics, serializers, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny, BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import CustomerAddress
from catalog.models import Category, Product, ProductPack
from catalog.units import Q2, fmt_qty, plain
from . import services
from .models import Cart, CartItem, Order, ShopProfile
from .pricing import check_quantity, qty_of
from .serializers import OrderSerializer, ShopProfileSerializer


class IsCustomer(BasePermission):
    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and u.role == "customer" and hasattr(u, "login_profile"))


class BigPage(PageNumberPagination):
    page_size = 60


def media_url(request, f):
    return request.build_absolute_uri(f.url) if f else None


def off(mrp, price):
    return int(((mrp - price) / mrp * 100).quantize(Decimal("1"))) if mrp and mrp > price else 0


def shop_product(p, request):
    """A product as the customer sees it: every way to buy it, how much is left, and 'coming soon' when it is out."""
    loose_left = p.pool_sellable(None)
    sellable = p.sellable
    options = []
    for k in p.packs.all():
        rate = k.online_rate
        mrp = max(k.mrp_value, rate)
        left = int(p.pool_sellable(k) // k.size)
        options.append({"key": f"p{k.id}", "kind": "pack", "pack": k.id, "label": k.label, "size": k.size, "price": rate, "mrp": mrp,
                        "off": off(mrp, rate), "max_qty": left, "step": 1})
    if p.loose_enabled:
        rate = p.online_rate
        mrp = max(p.mrp_value, rate)
        options.append({"key": "loose", "kind": "loose", "pack": None, "label": "Loose", "size": Decimal("1"), "price": rate, "mrp": mrp,
                        "off": off(mrp, rate), "max_qty": loose_left, "step": p.loose_step, "per": p.unit})
    out = all(Decimal(o["max_qty"]) <= 0 for o in options)
    return {"id": p.id, "product_name": p.product_name, "description": p.description, "image": media_url(request, p.image),
            "category": p.category_id, "category_name": p.category.category_name, "emoji": p.category.emoji, "unit": p.unit,
            "options": options, "status": "out" if out else "low" if sellable <= p.reorder_level else "in",
            "left": sellable, "left_text": fmt_qty(sellable, p.unit)}


class ShopProductSerializer(serializers.BaseSerializer):
    def to_representation(self, p):
        return shop_product(p, self.context["request"])


class ShopInfo(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        return Response(ShopProfileSerializer(ShopProfile.get(), context={"request": request}).data)


class ShopCategories(generics.ListAPIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    pagination_class = None

    def list(self, request, *a, **kw):
        qs = Category.objects.annotate(n=Count("products", filter=Q(products__is_active=True))).order_by("category_name")
        return Response([{"id": c.id, "name": c.category_name, "emoji": c.emoji, "count": c.n} for c in qs])


def shop_products_qs():
    packs = Prefetch("packs", queryset=ProductPack.objects.filter(is_active=True).order_by("size"))
    return (Product.objects.filter(is_active=True, is_listed=True).select_related("category").prefetch_related(packs).with_expiry()
            .annotate(oos=Case(When(live_qty__gt=0, then=Value(0)), default=Value(1), output_field=IntegerField()))
            .order_by("oos", "product_name"))


class ShopProducts(generics.ListAPIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    serializer_class = ShopProductSerializer
    pagination_class = BigPage

    def get_queryset(self):
        qs = shop_products_qs()
        p = self.request.query_params
        if p.get("search"):
            qs = qs.filter(Q(product_name__icontains=p["search"]) | Q(category__category_name__icontains=p["search"]))
        if p.get("category"):
            qs = qs.filter(category_id=p["category"])
        return qs


def cart_payload(customer, request):
    cart, _ = Cart.objects.get_or_create(customer=customer)
    items = list(cart.items.select_related("product__category", "pack")
                 .filter(product__is_active=True).filter(Q(pack__isnull=True) | Q(pack__is_active=True)).order_by("id"))
    prods = {p.id: p for p in Product.objects.filter(id__in={i.product_id for i in items})}
    rows, subtotal, mrp_total = [], Decimal("0"), Decimal("0")
    for i in items:
        src = i.pack or i.product
        rate = src.online_rate
        mrp = max(src.mrp_value, rate)
        size = i.pack.size if i.pack else Decimal("1")
        avail = prods[i.product_id].pool_sellable(i.pack) if i.product_id in prods else Decimal("0")
        subtotal += (rate * i.quantity).quantize(Q2)
        mrp_total += (mrp * i.quantity).quantize(Q2)
        rows.append({"key": f"{i.product_id}:{i.pack_id or 'loose'}", "product": i.product_id, "pack": i.pack_id, "name": i.product.product_name,
                     "label": i.pack.label if i.pack else "Loose", "emoji": i.product.category.emoji, "image": media_url(request, i.product.image),
                     "price": rate, "mrp": mrp, "unit": i.product.unit, "quantity": i.quantity, "size": size,
                     "step": 1 if i.pack else i.product.loose_step, "max_qty": int(avail // size) if i.pack else avail,
                     "line_total": (rate * i.quantity).quantize(Q2), "qty_text": plain(i.quantity) if i.pack else fmt_qty(i.quantity, i.product.unit)})
    return {"items": rows, "count": len(rows), "total": subtotal, "mrp_total": mrp_total, "savings": max(mrp_total - subtotal, Decimal("0"))}


class CartView(APIView):
    permission_classes = [IsCustomer]

    def get(self, request):
        return Response(cart_payload(request.user.login_profile, request))

    def put(self, request):
        """Set the quantity of one product option (a pack, or loose). quantity 0 removes it."""
        customer = request.user.login_profile
        d = request.data
        try:
            pid = int(d.get("product"))
            pack_id = int(d["pack"]) if d.get("pack") not in (None, "", "null") else None
            qty = Decimal(str(d.get("quantity")))
        except (TypeError, ValueError, ArithmeticError):
            raise ValidationError({"detail": "Invalid product or quantity."})
        product = Product.objects.with_expiry().filter(pk=pid, is_active=True).first()
        if not product:
            raise ValidationError({"detail": "This product is no longer available."})
        pack = None
        if pack_id:
            pack = ProductPack.objects.filter(pk=pack_id, product=product, is_active=True).first()
            if not pack:
                raise ValidationError({"detail": "This pack is no longer available."})
        elif not product.loose_enabled:
            raise ValidationError({"detail": f"{product.product_name} is sold in packs only."})
        cart, _ = Cart.objects.get_or_create(customer=customer)
        if qty <= 0:
            CartItem.objects.filter(cart=cart, product=product, pack=pack).delete()
        else:
            qty = qty_of(qty)
            check_quantity(product, pack, qty)
            others = sum(((i.quantity * (i.pack.size if i.pack else 1)) for i in cart.items.select_related("pack").filter(product=product)
                          if i.pack_id != pack_id), Decimal("0"))
            avail = product.pool_sellable(pack)
            if qty * (pack.size if pack else 1) > avail:
                what = f"{int(avail // pack.size)} box ({pack.label})" if pack else f"{fmt_qty(avail, product.unit)} loose"
                raise ValidationError({"detail": f"Only {what} of {product.product_name} available."})
            CartItem.objects.update_or_create(cart=cart, product=product, pack=pack, defaults={"quantity": qty})
        return Response(cart_payload(customer, request))

    def delete(self, request):
        CartItem.objects.filter(cart__customer=request.user.login_profile).delete()
        return Response(cart_payload(request.user.login_profile, request))


class CheckoutView(APIView):
    permission_classes = [IsCustomer]

    def post(self, request):
        customer = request.user.login_profile
        try:
            address = CustomerAddress.objects.get(pk=request.data.get("address_id"), customer=customer)
        except (CustomerAddress.DoesNotExist, ValueError, TypeError):
            raise ValidationError({"detail": "Choose a delivery address."})
        cart, _ = Cart.objects.get_or_create(customer=customer)
        items = [{"product": i.product_id, "pack": i.pack_id, "quantity": i.quantity} for i in cart.items.all()]
        method = request.data.get("payment_method")
        if not method:
            raise ValidationError({"detail": "Choose a payment method."})
        if method not in ("cod", "upi", "card"):
            raise ValidationError({"detail": "Unknown payment method."})
        order = services.create_order(items=items, order_type="online", customer=customer, address=address,
                                      created_by=request.user, payment_method=method)
        cart.items.all().delete()
        return Response(OrderSerializer(order).data, status=201)


def my_orders(request):
    return (Order.objects.filter(customer=request.user.login_profile)
            .select_related("customer", "payment", "assigned_staff", "address", "created_by")
            .prefetch_related("items__product", "history__updated_by").order_by("-created_at"))


class MyOrders(generics.ListAPIView):
    permission_classes = [IsCustomer]
    serializer_class = OrderSerializer
    pagination_class = None

    def get_queryset(self):
        return my_orders(self.request)


class CancelMyOrder(APIView):
    permission_classes = [IsCustomer]

    def post(self, request, pk):
        try:
            order = Order.objects.get(pk=pk, customer=request.user.login_profile)
        except Order.DoesNotExist:
            raise ValidationError({"detail": "Order not found."})
        if order.status not in ("pending", "confirmed"):
            raise ValidationError({"detail": "This order is already being packed or delivered and can't be cancelled."})
        services.change_status(order, "cancelled", request.user)
        return Response(OrderSerializer(my_orders(request).get(pk=pk)).data)


class AddressSerializer(serializers.ModelSerializer):
    class Meta:
        model = CustomerAddress
        fields = ["id", "label", "address", "city", "pincode", "latitude", "longitude"]
        extra_kwargs = {"label": {"required": False}, "latitude": {"required": False, "allow_null": True},
                        "longitude": {"required": False, "allow_null": True}}

    def validate(self, d):
        lat, lng = d.get("latitude"), d.get("longitude")
        if (lat is None) != (lng is None) or (lat is not None and not (-90 <= lat <= 90 and -180 <= lng <= 180)):
            raise serializers.ValidationError({"detail": "The map pin location is not valid. Move the pin and try again."})
        return d


class AddressViewSet(viewsets.ModelViewSet):
    permission_classes = [IsCustomer]
    serializer_class = AddressSerializer
    pagination_class = None
    http_method_names = ["get", "post", "delete"]

    def get_queryset(self):
        return CustomerAddress.objects.filter(customer=self.request.user.login_profile).order_by("-id")

    def perform_create(self, ser):
        ser.save(customer=self.request.user.login_profile)

    def perform_destroy(self, obj):
        if obj.orders.exists():  # keep history readable: orders point at this address
            raise ValidationError({"detail": "This address is used by an earlier order and can't be removed."})
        obj.delete()
