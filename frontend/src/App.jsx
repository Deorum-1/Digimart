import { Route, Routes, useLocation } from "react-router-dom";
import { useEffect } from "react";
import Layout from "./components/Layout.jsx";
import Home from "./pages/Home.jsx";
import Products from "./pages/Products.jsx";
import ProductDetail from "./pages/ProductDetail.jsx";
import Cart from "./pages/Cart.jsx";
import Checkout from "./pages/Checkout.jsx";
import PaymentResult from "./pages/PaymentResult.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import ForgotPassword from "./pages/ForgotPassword.jsx";
import ResetPassword from "./pages/ResetPassword.jsx";
import VerifyEmail from "./pages/VerifyEmail.jsx";
import Account from "./pages/Account.jsx";
import Orders from "./pages/Orders.jsx";
import OrderDetail from "./pages/OrderDetail.jsx";
import Addresses from "./pages/Addresses.jsx";
import Profile from "./pages/Profile.jsx";
import Notifications from "./pages/Notifications.jsx";
import Wishlist from "./pages/Wishlist.jsx";
import Invoices from "./pages/Invoices.jsx";
import BusinessRegister from "./pages/BusinessRegister.jsx";
import BusinessPortal from "./pages/BusinessPortal.jsx";
import Support from "./pages/Support.jsx";
import TrackOrder from "./pages/TrackOrder.jsx";
import Faq from "./pages/Faq.jsx";
import StaticPage from "./pages/StaticPage.jsx";
import Contact from "./pages/Contact.jsx";
import Admin from "./pages/Admin.jsx";
import NotFound from "./pages/NotFound.jsx";
import RequireAuth from "./components/RequireAuth.jsx";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <Layout>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/products" element={<Products />} />
        <Route path="/products/:id" element={<ProductDetail />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/checkout" element={<RequireAuth><Checkout /></RequireAuth>} />
        <Route path="/payment-result" element={<RequireAuth><PaymentResult /></RequireAuth>} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/account" element={<RequireAuth><Account /></RequireAuth>} />
        <Route path="/account/orders" element={<RequireAuth><Orders /></RequireAuth>} />
        <Route path="/account/orders/:id" element={<RequireAuth><OrderDetail /></RequireAuth>} />
        <Route path="/account/addresses" element={<RequireAuth><Addresses /></RequireAuth>} />
        <Route path="/account/profile" element={<RequireAuth><Profile /></RequireAuth>} />
        <Route path="/account/notifications" element={<RequireAuth><Notifications /></RequireAuth>} />
        <Route path="/account/wishlist" element={<RequireAuth><Wishlist /></RequireAuth>} />
        <Route path="/account/invoices" element={<RequireAuth><Invoices /></RequireAuth>} />
        <Route path="/business" element={<RequireAuth><BusinessPortal /></RequireAuth>} />
        <Route path="/business/register" element={<RequireAuth><BusinessRegister /></RequireAuth>} />
        <Route path="/support" element={<Support />} />
        <Route path="/track" element={<TrackOrder />} />
        <Route path="/faq" element={<Faq />} />
        <Route path="/quote" element={<Contact intent="quote" />} />
        <Route path="/contact" element={<Contact intent="contact" />} />
        <Route path="/pages/:slug" element={<StaticPage />} />
        <Route path="/admin" element={<RequireAuth admin><Admin /></RequireAuth>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  );
}
