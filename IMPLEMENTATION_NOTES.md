# Namma Mart - Purchase-first inventory and weighted billing

Database: `mart` (SQLite by default; PostgreSQL when `DB_ENGINE=postgres`).

## Inventory rules
- Category and product records are catalogue data; creating a product never creates stock.
- A vendor purchase is the only way to add stock. Every purchase line requires an expiry date.
- Purchase rows can be loose base quantities or configured packs/boxes. Pack quantity is converted to the product base unit.
- Stock is stored in the product base unit: `kg`, `l`, or `piece`. Examples: 0.500 kg = 500 g; 0.500 l = 500 ml.
- Loose selling uses the product's `loose_step`; packs are sold in whole pack counts.
- Counter and online order creation both consume the same batch stock. The backend validates stock again and consumes earliest-expiry batches first (FEFO).
- Expired batches are not sellable. Expiry alert days are stored per purchase batch.
- Direct product stock adjustment endpoint is intentionally rejected; record a vendor purchase instead.

## Receipt
The POS bill preview and print component is `frontend/src/components/Receipt.jsx`. It prints shop details, bill number/date, customer/cashier, item/rate/quantity/amount, MRP savings, discount, total and payment. Paper width can be configured as 58mm or 80mm in Shop & bill settings.

## Setup
See `README.md`. Copy `backend/.env.example` to `backend/.env`. Default database is `mart.sqlite3` in the backend folder.
