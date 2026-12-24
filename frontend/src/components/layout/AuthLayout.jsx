import { Link } from 'react-router-dom';
import { Logo } from './Navbar.jsx';
export default function AuthLayout({ title, sub, emoji = '🛍️', children }) {
  return <div className="container"><div className="auth">
    <div className="side"><div className="e">{emoji}</div><h1>ShopSphere</h1><p style={{ opacity: .9 }}>Everything you need, all in one place.</p></div>
    <div className="form"><div style={{ marginBottom: 18 }}><Logo /></div><h2>{title}</h2><p className="muted" style={{ marginBottom: 20 }}>{sub}</p>{children}
      <p className="muted mt2" style={{ fontSize: '.85rem' }}><Link to="/">← Back to store</Link></p></div></div></div>;
}
