# ShopSphere – MERN multi-vendor marketplace (frontend + backend)

```
ShopSphere-MERN/
├── backend/    Express + MongoDB (Atlas) + Razorpay      → http://localhost:5000
└── frontend/   React + Vite (talks to the backend API)   → http://localhost:5173
```

## 1. Unzip
Unzip into a **fresh** folder such as `D:\ShopSphere-MERN` (don't unzip over your old frontend – old `postcss.config.js` / Tailwind files cause errors).

## 2. MongoDB Atlas (database name: `shopsphere`)
1. https://cloud.mongodb.com → create a free **M0** cluster.
2. **Database Access** → *Add New Database User* → username + password (use letters/numbers only, it keeps the URL simple).
3. **Network Access** → *Add IP Address* → *Add Current IP* (or `0.0.0.0/0` for testing only).
4. **Database → Connect → Drivers** → copy the string, it looks like
   `mongodb+srv://USER:PASSWORD@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority`
5. Insert the database name **`shopsphere`** before the `?` and replace `USER` / `PASSWORD`:
   `mongodb+srv://USER:PASSWORD@cluster0.abcde.mongodb.net/shopsphere?retryWrites=true&w=majority`
   (if the password has symbols like `@ : / #`, URL-encode them, e.g. `@` → `%40`)
6. You do **not** create collections by hand. Mongoose creates them automatically the first time data is saved (`npm run seed` does that). They will appear in Atlas → Browse Collections:

`users, sessions, tokens, sellerprofiles, categories, brands, products, carts, wishlists, addresses, counters, orders, sellerorders, payments, paymentevents, inventorylogs, coupons, couponusages, reviews, shipments, returnrequests, refunds, notifications, supporttickets, banners, cmspages, auditlogs, settings, sellerpayouts`

## 3. Backend setup (PowerShell)
```powershell
cd D:\ShopSphere-MERN\backend
copy .env.example .env
notepad .env          # paste MONGODB_URI, set JWT_ACCESS_SECRET (see below)
npm install
npm run seed          # creates collections + demo data (categories, 16 products, demo users)
npm run dev           # API on http://localhost:5000/api/v1/health
```
Generate a strong JWT secret and paste it as `JWT_ACCESS_SECRET`:
```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
## 4. Frontend setup
```powershell
cd D:\ShopSphere-MERN\frontend
npm install
npm run dev           # http://localhost:5173  (Vite proxies /api to the backend)
```
## 5. Demo logins (created by `npm run seed` – change before going live)
| Role | Email | Password |
|---|---|---|
| Admin | admin@shopsphere.test | Admin@12345 |
| Seller | seller@shopsphere.test | Seller@12345 |
| Customer | customer@shopsphere.test | Customer@12345 |
| Delivery | delivery@shopsphere.test | Delivery@12345 |

Re-seed from scratch (wipes data): `npm run seed -- --force`.

## 6. Razorpay setup – step by step
**Where each value goes** (all in `backend/.env`; the secret never goes in the frontend):

| .env variable | Where to get it |
|---|---|
| `RAZORPAY_KEY_ID` | Dashboard → Account & Settings → API Keys |
| `RAZORPAY_KEY_SECRET` | same page (shown only once when generated) |
| `RAZORPAY_WEBHOOK_SECRET` | You invent it (long random string) and type the same value in the webhook form |

1. Sign up at https://dashboard.razorpay.com and keep the dashboard in **Test Mode** (toggle at the top).
2. **Account & Settings → API Keys → Generate Test Key.** Copy *Key Id* (`rzp_test_…`) and *Key Secret* into `backend/.env`.
3. Restart the backend. The console must print `💳 Razorpay: configured`.
4. Test it: log in as the customer → add a product → Checkout → **Pay online**. Use Razorpay's test card / UPI details from their Test Mode docs (e.g. UPI `success@razorpay` succeeds, `failure@razorpay` fails). No real money moves in test mode.
5. **What happens in the code** (`backend/src/modules/payments.js`):
   - `POST /payments/create-order` – the server reads the amount from your database and creates the Razorpay order.
   - Razorpay Checkout opens in the browser (`frontend/src/services/payment.js`).
   - `POST /payments/verify` – the server checks the HMAC signature **and** re-fetches the payment from Razorpay (status + amount) before marking the order paid.
6. **Webhook (safety net if the customer closes the tab after paying).** Razorpay must reach a public HTTPS URL, so for local development use ngrok:
   ```powershell
   ngrok http 5000        # copy the https://xxxx.ngrok-free.app address
   ```
   Dashboard → **Account & Settings → Webhooks → Add New Webhook**
   - URL: `https://xxxx.ngrok-free.app/api/v1/payments/webhook`
   - Secret: exactly the value of `RAZORPAY_WEBHOOK_SECRET`
   - Events: `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`, `refund.failed`
   The webhook handler verifies the signature on the **raw body**, ignores duplicate events (stored in `paymentevents`) and is safe to run together with `/verify`.
7. **Refunds**: Admin → Refunds → *Process refund* (or automatic when a paid order is cancelled) calls Razorpay's refund API; `refund.processed` confirms it.
8. **Going live**: complete Razorpay KYC, generate **Live** keys, put them in your server's environment variables (never in git), and create a second webhook that points to your production URL.

If Razorpay keys are missing, **Cash on Delivery** still works and online payment shows a clear message.

## 7. Try the full marketplace flow
1. **Customer** registers / logs in, adds items, applies `SAVE10`, checks out (COD or Razorpay).
2. **Seller** → Orders → *Start processing* → *Mark packed* (creates a shipment).
3. **Admin** → Deliveries → *Auto-assign partner*.
4. **Delivery** → Picked up → Out for delivery → Delivered (COD is marked paid on delivery).
5. **Customer** → reviews the product, or requests a return → Seller approves/receives → Admin processes the refund.
6. **Seller** → Earnings shows commission deducted; **Admin** → Seller payouts creates & marks payouts.
7. New seller: Become a seller → **Admin → Sellers → Approve** → seller adds products → **Admin → Products → Approve**.

## 8. Deploying (later)
Backend (Render/Railway): set the same variables as `.env`, plus `NODE_ENV=production`, `CLIENT_URL=https://your-frontend`, `COOKIE_SAMESITE=none`.
Frontend (Vercel/Netlify): set `VITE_API_URL=https://your-backend/api/v1`. Add your frontend URL to Atlas network access rules as needed.

## 9. What is and isn't included
Included: auth (JWT access + rotating refresh sessions in httpOnly cookies, lockout, email verify, password reset), RBAC, seller onboarding & approval, catalog with server-side search/filter/sort/pagination, cart/wishlist/addresses, server-side pricing + coupons, atomic stock reservation, parent orders + seller sub-orders + commission, Razorpay + COD, webhooks, shipments & delivery partners, cancellations, returns, refunds, reviews, notifications, support tickets, CMS/banners, admin reports, audit logs, settings.
Not included yet (planned next): Cloudinary image upload (products currently use emoji or pasted https image URLs), Redis caching, background job queue (a simple timer releases unpaid orders), Swagger docs, automated tests, guest-cart merge (cart requires login), live email (links print in the backend console until you add SMTP settings).
