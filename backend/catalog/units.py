"""Quantity helpers. Stock and quantities are stored in the product's base unit (kg / l / piece)
as decimals with 3 places, so 100 ml = 0.100 l and half a kilo = 0.500 kg."""
from decimal import Decimal

Q3 = Decimal("0.001")
Q2 = Decimal("0.01")


def plain(d):
    """Decimal without trailing zeros or exponent: 1E+3 -> '1000', 0.500 -> '0.5'."""
    return format(Decimal(d).normalize(), "f")


def fmt_qty(q, unit):
    """0.1 l -> '100 ml', 2 kg -> '2 kg', 4 piece -> '4 pcs'."""
    q = Decimal(q or 0)
    if unit == "piece":
        return f"{plain(q)} pc" if q == 1 else f"{plain(q)} pcs"
    if 0 < q < 1:
        return f"{plain(q * 1000)} {'g' if unit == 'kg' else 'ml'}"
    return f"{plain(q)} {'kg' if unit == 'kg' else 'L'}"


def money(d):
    return Decimal(d).quantize(Q2)
