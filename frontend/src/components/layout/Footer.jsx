import { Link } from 'react-router-dom';
import { Logo } from './Navbar.jsx';
export default function Footer() {
  return <footer className="footer"><div className="container">
    <div className="fg">
      <div><div style={{ color: '#fff' }}><Logo /></div><p style={{ marginTop: 10, maxWidth: 280 }}>Discover. Shop. Enjoy. One marketplace, thousands of trusted sellers.</p></div>
      <div><h4>Company</h4><Link to="/about">About us</Link><Link to="/contact">Contact</Link><Link to="/faq">FAQ</Link><Link to="/become-seller">Become a seller</Link></div>
      <div><h4>Policies</h4><Link to="/privacy-policy">Privacy</Link><Link to="/terms">Terms</Link><Link to="/return-policy">Returns</Link><Link to="/shipping-policy">Shipping</Link><Link to="/cancellation-policy">Cancellation</Link></div>
      <div><h4>Account</h4><Link to="/account">My account</Link><Link to="/account/orders">Orders</Link><Link to="/wishlist">Wishlist</Link><Link to="/account/support">Support</Link></div>
    </div><div className="copy">© 2026 ShopSphere. All rights reserved.</div></div></footer>;
}
