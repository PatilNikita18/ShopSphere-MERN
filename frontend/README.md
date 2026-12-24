# ShopSphere – Frontend (React + Vite)

```
cd ShopSphere-MERN/frontend
npm install
npm run dev      # http://localhost:5173
```

## Try the roles
Open `/login`, enter any email and a 6+ character password, and pick a **demo role**
(Customer / Seller / Admin / Delivery). Role selection is a frontend preview only —
the backend must enforce real permissions.

## What's included
- Customer storefront: home, listing (filters, sort, pagination), categories, search, product details, cart (coupon `SAVE10`), wishlist, checkout, order success, order tracking
- Auth: login, register, forgot/reset password, verify email, OTP, become-seller
- Customer account: dashboard, profile, addresses, orders, order details, returns, reviews, notifications, support
- Seller panel (20 routes), Admin panel (29 routes), Delivery panel (8 routes)
- Public info pages, 403 / 404 / 500 pages

Data lives in `src/data/mock.js` and `src/data/sample.js`. Replace it with API calls in `src/services/` when your Express backend is ready.
