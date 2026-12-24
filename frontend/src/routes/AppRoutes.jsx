import { Routes, Route } from 'react-router-dom';
import CustomerLayout from '../components/layout/CustomerLayout.jsx';
import AccountLayout from '../components/layout/AccountLayout.jsx';
import DashboardLayout from '../components/layout/DashboardLayout.jsx';
import { ProtectedRoute, RoleProtectedRoute } from '../components/common/ProtectedRoute.jsx';
import * as S from '../pages/public/Storefront.jsx';
import * as A from '../pages/auth/AuthPages.jsx';
import * as C from '../pages/customer/AccountPages.jsx';
import * as I from '../pages/public/InfoPages.jsx';
import { sellerNav, sellerRoutes } from '../pages/seller/SellerPages.jsx';
import { adminNav, adminRoutes } from '../pages/admin/AdminPages.jsx';
import { deliveryNav, deliveryRoutes } from '../pages/delivery/DeliveryPages.jsx';
const nested = rs => rs.map(([p, el]) => p === '' ? <Route key="i" index element={el} /> : <Route key={p} path={p} element={el} />);
export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<CustomerLayout />}>
        <Route path="/" element={<S.Home />} />
        <Route path="/products" element={<S.Products />} />
        <Route path="/products/:slug" element={<S.ProductDetails />} />
        <Route path="/category/:slug" element={<S.Category />} />
        <Route path="/search" element={<S.Search />} />
        <Route path="/cart" element={<S.Cart />} />
        <Route path="/wishlist" element={<S.Wishlist />} />
        <Route path="/checkout" element={<S.Checkout />} />
        <Route path="/order-success/:id" element={<S.OrderSuccess />} />
        <Route path="/track-order/:id" element={<S.TrackOrder />} />
        <Route path="/become-seller" element={<A.BecomeSeller />} />
        <Route path="/about" element={<I.About />} /><Route path="/contact" element={<I.Contact />} /><Route path="/faq" element={<I.FAQ />} />
        <Route path="/privacy-policy" element={<I.Privacy />} /><Route path="/terms" element={<I.Terms />} />
        <Route path="/return-policy" element={<I.ReturnPolicy />} /><Route path="/shipping-policy" element={<I.ShippingPolicy />} /><Route path="/cancellation-policy" element={<I.CancellationPolicy />} />
        <Route path="/unauthorized" element={<I.Unauthorized />} /><Route path="/server-error" element={<I.ServerError />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/account" element={<AccountLayout />}>
            <Route index element={<C.AccDashboard />} /><Route path="profile" element={<C.Profile />} /><Route path="addresses" element={<C.Addresses />} />
            <Route path="orders" element={<C.Orders />} /><Route path="orders/:id" element={<C.OrderDetails />} /><Route path="returns" element={<C.Returns />} />
            <Route path="reviews" element={<C.Reviews />} /><Route path="notifications" element={<C.Notifications />} /><Route path="support" element={<C.Support />} />
          </Route>
        </Route>
        <Route path="*" element={<I.NotFound />} />
      </Route>
      <Route path="/login" element={<A.Login />} /><Route path="/register" element={<A.Register />} />
      <Route path="/forgot-password" element={<A.ForgotPassword />} /><Route path="/reset-password/:token" element={<A.ResetPassword />} />
      <Route path="/verify-email" element={<A.VerifyEmail />} />
      <Route element={<RoleProtectedRoute role="seller" />}><Route path="/seller" element={<DashboardLayout nav={sellerNav} base="/seller" title="Seller panel" />}>{nested(sellerRoutes)}</Route></Route>
      <Route element={<RoleProtectedRoute role="admin" />}><Route path="/admin" element={<DashboardLayout nav={adminNav} base="/admin" title="Admin panel" />}>{nested(adminRoutes)}</Route></Route>
      <Route element={<RoleProtectedRoute role="delivery" />}><Route path="/delivery" element={<DashboardLayout nav={deliveryNav} base="/delivery" title="Delivery partner panel" />}>{nested(deliveryRoutes)}</Route></Route>
    </Routes>
  );
}
