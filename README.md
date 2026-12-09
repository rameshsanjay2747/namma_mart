# Namma Mart: grocery shop (Django + React)

Customer app (mobile first) + counter POS + admin. Stock has **boxes and loose**, every stock entry has an **expiry date**, bills are **thermal-printer ready**.

## Run it (Windows / Mac / Linux)

### 1. Backend
```
cd backend
python -m venv venv
venv\Scripts\activate            (Mac/Linux: source venv/bin/activate)
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_demo       (optional demo data. skip if you use your own data)
python manage.py runserver
```
**Database name:** `mart`. With the default SQLite setting, Django creates `backend/mart.sqlite3`. For PostgreSQL, create the database first with `CREATE DATABASE mart;` and set `DB_ENGINE=postgres` in `backend/.env`. If you are moving from the old `total_product.sqlite3`, back it up and rename it to `mart.sqlite3` before running migrations; do not overwrite an existing database.

### 2. Frontend
```
cd frontend
npm install
npm run dev                       -> http://localhost:5173
```
Shop for customers: `/shop` . Staff / admin: `/login`.

Demo logins (after `seed_demo`): admin `admin / Admin@12345` , cashier `staff / Staff@12345` , delivery `delivery / Delivery@12345` , customer `priya@mail.com / Cust@12345`.

## What is new

| Feature | Where |
|---|---|
| **Box + loose** for every product (1 L bottle + 100 ml loose, combo of 4 soaps + single soap, 1 kg pista + 100 g) | Products → Add product, Purchases rows, POS, shop |
| **Expiry date compulsory** on Add product, Add stock and every Purchase row | Products, Purchases |
| **"Alert me before (days)"** per entry. e.g. expiry 11/12/2026 and 10 days → appears on the dashboard on 01/12/2026 | Dashboard, Expiry alerts |
| Sell near-expiry stock to wholesale at a low price (buyer, amount) or write it off | Expiry alerts |
| Stock is used **first-expiry-first**, expired stock is never sold | automatic |
| Low stock → customer sees **"Only 10 kg left"**, out of stock → **"Coming soon"** | Shop |
| Product **photo upload** (emoji tile if no photo) | Products |
| Customer sign-up needs **email OTP** (6 digits, 10 minutes, 5 tries, resend after 30 s) | Shop sign-up |
| Delivery address with **map pin + current location** (Swiggy style), saved with latitude / longitude; admin gets a "navigate" link | Cart, Account |
| **Thermal bill**: shop name, logo, contact, GSTIN, MRP, our price, per-line "you save", extra discount, **YOU SAVED ₹X** | POS, Orders, shop "View bill" |
| Counter discount: customer asks 639 → 600, type the final amount (or tap *Round to ₹600*); discount is printed on the bill | POS |
| Shop name / logo / phone / paper width 58 or 80 mm | Shop & bill (admin) |
| **Income & expense** (admin): income = counter + online money actually received + wholesale sales; expense = vendor payments + rent / salary / electricity you add. Profit, daily chart, statement, "customers owe you", "you owe vendors" | Income & expense |
| **Existing violet + mango theme retained**; existing admin phone menu and responsive stat cards are unchanged | whole app |\n| Mobile-first customer UI: bottom tabs, floating cart bar, option sheet, savings banner | /shop |

**MRP field** = the printed MRP / price in other supermarkets. "You saved" = MRP − what the customer pays.
Online customers use *Online price*; counter uses *Counter price*. Selling price cannot be more than MRP.

## Printing the thermal bill
Bill → **Print bill**. In the browser print window choose your thermal printer, margins *None*, scale 100%. Set paper width in *Shop & bill*.

## Email (OTP) : the code goes to the email the CUSTOMER types
The customer gets the OTP in **their own email**. You (the shop) only need one *sender* Gmail so the app can send mail.
**Easiest:** `python manage.py setup_email` (asks your Gmail + App Password, saves it, sends a test).

### Manual way
If you see the code only in the terminal, it means `backend/.env` has no email login yet (testing mode).

1. In `backend` folder copy the sample: `copy .env.example .env` (Mac/Linux: `cp .env.example .env`)
2. Google Account → Security → turn **2-Step Verification ON**
3. Google Account → Security → **App passwords** → create one → copy the 16 letters
4. Open `backend/.env` and fill (spaces in the password are fine):
```
EMAIL_HOST_USER=yourshop@gmail.com
EMAIL_HOST_PASSWORD=abcd efgh ijkl mnop
```
5. **Restart** `python manage.py runserver`
6. Test: `python manage.py test_email yourother@gmail.com` → it prints `Sent`, then check inbox / spam.

With these two lines filled, emails are sent automatically. If sending fails, the sign-up screen and the terminal show the exact reason (for example wrong app password).
Other providers (Outlook, Zoho, Brevo…): also set `EMAIL_HOST` and `EMAIL_PORT`.

## Customer sign-up on a phone (email verification)
The verification email has a big **"Verify my email"** button and the 6-digit code. On the phone: open the mail → tap the button → you are verified and signed in. Typing the code also works (it submits by itself after the 6th digit).

Test with a real phone (same Wi-Fi as the laptop):
1. Laptop: run backend (`python manage.py runserver`) and frontend (`npm run dev`).
2. Laptop: `ipconfig` (Mac/Linux: `ifconfig`) → note the IPv4 address, e.g. `192.168.1.7`.
3. Phone browser: `http://192.168.1.7:5173/shop` → Create account.
4. Windows asks to allow Node.js through the firewall → allow on *Private networks*.
5. The button in the email automatically opens `http://192.168.1.7:5173/shop/verify...` (the address the phone used).
6. After deploying, set `FRONTEND_URL=https://yourshop.com` in `backend/.env`.

The email only reaches the inbox when `EMAIL_HOST_USER` and `EMAIL_HOST_PASSWORD` are filled in `backend/.env` (see Email section above).

## Map / current location
Uses OpenStreetMap + Leaflet (free, no key). Browsers allow "current location" only on **https** or `localhost`. Testing on a phone over Wi-Fi (`http://192.168...`) will not give GPS; deploy with https (or use an https tunnel) for that. For heavy traffic switch to a paid geocoder (Google / MapTiler).

## Tests
`cd backend && python manage.py test` (20 checks: expiry rules, box + loose billing, discount, OTP, expiry alerts, wholesale, shop stock labels, cart, addresses, income & expense).


## Inventory rule (purchase-first workflow)

- Categories and Products are catalogue records only. Creating a product does not create stock.
- Stock can be added only by completing a vendor purchase in **Purchases**.
- Every purchase line requires an expiry date and supports loose quantity or a configured pack/box.
- Pack purchases are converted to base units using the pack size; loose and pack sales draw down the same base-unit stock.
- Direct `/api/products/<id>/add-stock/` requests are rejected. Use the purchase endpoint instead.

- Customer delivery address text fields (house/flat, street/area, city, pincode) are optional. Customers can still use the map pin/current location.
