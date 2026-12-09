"""All stock-changing logic lives here so online orders and POS bills share one path."""
from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.db.models import F
from rest_framework.exceptions import ValidationError

from accounts.models import Customer
from catalog import stock
from catalog.units import fmt_qty
from .models import Order, OrderItem, OrderItemBatch, OrderStatusHistory, Payment, PaymentEntry
from .pricing import price_lines


def add_payment_entry(payment, amount, method, user=None, note=""):
    """Record money received against one order and keep the order's paid total and status in step."""
    PaymentEntry.objects.create(order_id=payment.order_id, created_by=user, amount=amount, payment_method=method, note=note)
    payment.paid_amount += amount
    payment.payment_status = "paid" if payment.paid_amount >= payment.amount else "partial"
    payment.save(update_fields=["paid_amount", "payment_status"])


@transaction.atomic
def receive_customer_payment(*, customer, amount, method="cash", note="", user=None):
    """A customer pays part (or all) of what they owe. Applied to their oldest unpaid orders first."""
    try:
        amount = Decimal(str(amount)).quantize(Decimal("0.01"))
    except (InvalidOperation, TypeError, ValueError):
        raise ValidationError({"amount": "Enter a valid amount."})
    if amount <= 0:
        raise ValidationError({"amount": "Amount must be more than zero."})
    if method not in ("cash", "upi", "card"):
        raise ValidationError({"payment_method": "Choose cash, UPI or card."})
    unpaid = list(Payment.objects.select_for_update().filter(order__customer=customer, paid_amount__lt=F("amount"))
                  .exclude(order__status="cancelled").order_by("order__created_at", "order_id"))
    due = sum((p.amount - p.paid_amount for p in unpaid), Decimal("0"))
    if amount > due:
        raise ValidationError({"amount": f"{customer.customer_name} only owes ₹{due}."})
    left = amount
    for p in unpaid:
        take = min(left, p.amount - p.paid_amount)
        add_payment_entry(p, take, method, user, note or "Balance payment")
        left -= take
        if left <= 0:
            break


@transaction.atomic
def record_order_payment(*, order, amount, method="cash", user=None):
    """Delivery staff / admin types the amount actually received for one order.
    Admin's option decides the rule: Full -> must be the whole balance, Partial -> any amount up to the balance."""
    if method not in ("cash", "upi", "card"):
        raise ValidationError({"payment_method": "Choose cash, UPI or card."})
    try:
        amt = Decimal(str(amount)).quantize(Decimal("0.01"))
    except (InvalidOperation, TypeError, ValueError):
        raise ValidationError({"amount": "Enter the amount received."})
    pay = Payment.objects.select_for_update().select_related("order").get(order_id=order.pk)
    if pay.order.status == "cancelled":
        raise ValidationError({"amount": "This order is cancelled."})
    due = pay.amount - pay.paid_amount
    if due <= 0:
        raise ValidationError({"amount": "This order is already fully paid."})
    if amt <= 0:
        raise ValidationError({"amount": "Amount must be more than zero."})
    if amt > due:
        raise ValidationError({"amount": f"Only ₹{due} is pending on this order."})
    if pay.collect_mode == "full" and amt != due:
        raise ValidationError({"amount": f"Admin set this order to Full payment. Collect the whole ₹{due}."})
    add_payment_entry(pay, amt, method, user, "Collected by " + (user.username if user else "staff"))


@transaction.atomic
def collect_from_customer(*, customer, mode, amount=None, method="cash", note="", user=None):
    """Admin collects money from an online customer.
    full    -> the whole balance must be collected (an amount that is not the full balance is rejected).
    partial -> less than the balance (0 is allowed: it only marks the customer as 'pays later'); the rest stays due."""
    if mode not in ("full", "partial"):
        raise ValidationError({"mode": "Choose Partial or Full."})
    if method not in ("cash", "upi", "card"):
        raise ValidationError({"payment_method": "Choose cash, UPI or card."})
    unpaid = list(Payment.objects.select_for_update().filter(order__customer=customer, paid_amount__lt=F("amount"))
                  .exclude(order__status="cancelled").order_by("order__created_at", "order_id"))
    due = sum((p.amount - p.paid_amount for p in unpaid), Decimal("0"))
    if due <= 0:
        raise ValidationError({"amount": f"{customer.customer_name} has nothing pending."})
    try:
        amt = Decimal(str(amount if amount not in (None, "") else 0)).quantize(Decimal("0.01"))
    except (InvalidOperation, ValueError):
        raise ValidationError({"amount": "Enter a valid amount."})
    if mode == "full":
        if amount not in (None, "") and amt != due:
            raise ValidationError({"amount": f"Full payment means the whole balance: ₹{due}."})
        amt = due
    else:
        if amt < 0:
            raise ValidationError({"amount": "Amount cannot be negative."})
        if amt >= due:
            raise ValidationError({"amount": f"Partial must be less than the balance ₹{due}. Choose Full to collect everything."})
    for p in unpaid:
        p.collect_mode = mode
        p.save(update_fields=["collect_mode"])
    if amt > 0:
        receive_customer_payment(customer=customer, amount=amt, method=method, note=note or f"{mode.title()} payment", user=user)


@transaction.atomic
def create_order(*, items, order_type, customer=None, address=None, created_by=None, payment_method="cash", paid=None, discount=None):
    """items: [{"product": id, "pack": id|None, "quantity": n}]. pack empty = loose (quantity in kg / L / pieces).
    paid = amount received now (POS default: the full total; online orders default to 0, paid on delivery).
    discount = extra rupees off at the counter, e.g. 39 when 639 is rounded down to 600.
    Stock comes from the batches that expire first, and is locked so it can never oversell."""
    lines = price_lines(items, order_type)

    if customer is None:
        customer, _ = Customer.objects.get_or_create(user=None, customer_type="offline", customer_name="Walk-in customer")

    is_pos = order_type == "pos"
    subtotal = sum((l["amount"] for l in lines), Decimal("0"))
    mrp_total = sum((l["mrp_amount"] for l in lines), Decimal("0"))
    try:
        disc = Decimal(str(discount or 0)).quantize(Decimal("0.01")) if is_pos else Decimal("0")
    except (InvalidOperation, ValueError):
        raise ValidationError({"discount": "Enter a valid discount."})
    if disc < 0 or disc > subtotal:
        raise ValidationError({"discount": f"Discount must be between 0 and {subtotal}."})
    total = subtotal - disc

    order = Order.objects.create(customer=customer, address=address, created_by=created_by, order_type=order_type,
                                 status="delivered" if is_pos else "pending", mrp_total=mrp_total, subtotal=subtotal,
                                 discount_amount=disc, total_amount=total)
    for l in lines:
        p = l["product"]
        item = OrderItem.objects.create(order=order, product=p, pack=l["pack"], pack_label=l["label"], unit=p.unit, quantity=l["qty"],
                                        size=l["size"], unit_price=l["rate"], mrp=l["mrp"])
        try:
            used = stock.consume(p, l["base"], pack=l["pack"], user=created_by, note=f"Order #{order.id}")
        except stock.InsufficientStock as e:
            if l["pack"]:
                raise ValidationError({"items": f"{p.product_name} ({l['label']}): only {int(e.available // l['size'])} box purchased/in stock. You cannot sell more than purchased."})
            raise ValidationError({"items": f"{p.product_name} loose: only {fmt_qty(e.available, p.unit)} purchased/in stock. You cannot sell more than purchased."})
        OrderItemBatch.objects.bulk_create([OrderItemBatch(item=item, batch=b, quantity=q) for b, q in used])

    try:
        paid = total if (paid is None or paid == "") and is_pos else Decimal(str(paid or 0)).quantize(Decimal("0.01"))
    except (InvalidOperation, ValueError):
        raise ValidationError({"paid": "Enter a valid amount."})
    if paid < 0 or paid > total:
        raise ValidationError({"paid": f"Amount paid must be between 0 and {total}."})
    payment = Payment.objects.create(order=order, amount=total, payment_method=payment_method, payment_status="pending")
    if paid > 0:
        add_payment_entry(payment, paid, payment_method, created_by, "Paid at billing")
    OrderStatusHistory.objects.create(order=order, updated_by=created_by, status=order.status)
    return order


@transaction.atomic
def change_status(order, new_status, user):
    order = Order.objects.select_for_update().get(pk=order.pk)
    if new_status not in Order.STATUSES:
        raise ValidationError({"status": "Unknown status."})
    if order.status == new_status:
        return order
    if order.status == "cancelled":
        raise ValidationError({"status": "Cancelled orders cannot be reopened."})
    if new_status == "cancelled":
        if order.status == "delivered":
            raise ValidationError({"status": "Delivered orders cannot be cancelled."})
        for it in order.items.select_related("product").prefetch_related("allocations"):  # put stock back in the batch it came from
            back = Decimal("0")
            for a in it.allocations.all():
                stock.restore(a.batch_id, a.quantity, user=user, note=f"Cancelled order #{order.id}")
                back += a.quantity
            if back < it.base_qty:  # bills made before batch tracking: return the rest as an undated batch
                stock.add_batch(it.product, it.base_qty - back, expiry=None, pack=it.pack, listed=True, user=user, note=f"Cancelled order #{order.id}", kind="return")
        order.payment.payment_status = "refunded" if order.payment.paid_amount > 0 else "cancelled"
        order.payment.save(update_fields=["payment_status"])
    if new_status == "delivered":  # "full" orders: whatever was still due is collected at the door. "partial" orders keep their balance.
        pay = order.payment
        if pay.collect_mode == "full" and pay.paid_amount < pay.amount:
            add_payment_entry(pay, pay.amount - pay.paid_amount, pay.payment_method, user, "Collected on delivery")
    order.status = new_status
    order.save(update_fields=["status"])
    OrderStatusHistory.objects.create(order=order, updated_by=user, status=new_status)
    return order
