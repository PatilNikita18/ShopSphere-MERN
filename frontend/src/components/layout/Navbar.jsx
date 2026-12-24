import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext.jsx';
export const Logo = () => <Link to="/" className="logo"><i />ShopSphere</Link>;
const HOME = { customer: '/account', seller: '/seller', admin: '/admin', delivery: '/delivery' };
export default function Navbar() {
  const { cartCount, wishIds, user, logout, categories } = useApp(); const nav = useNavigate(); const [q, setQ] = useState('');
  return (<>
    <div className="topbar">Free delivery on orders above ₹999 · Use code SAVE10 for 10% off</div>
    <header className="nav"><div className="container">
      <Logo />
      <form className="search" onSubmit={e => { e.preventDefault(); q.trim() && nav(`/search?q=${encodeURIComponent(q.trim())}`); }}>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search for products, brands and more" aria-label="Search" /><button>Search</button></form>
      <div className="icons">
        <Link to="/wishlist" className="ibtn" aria-label="Wishlist">♡{wishIds.length > 0 && <span className="badge-n">{wishIds.length}</span>}</Link>
        <Link to="/cart" className="ibtn" aria-label="Cart">🛒{cartCount > 0 && <span className="badge-n">{cartCount}</span>}</Link>
        {user ? <div className="menu"><button className="btn ghost sm" style={{ height: 40 }}>👤 {user.name.split(' ')[0]}</button>
          <div className="drop"><Link to={HOME[user.role]}>{user.role === 'customer' ? 'My account' : 'Dashboard'}</Link>{user.role === 'customer' && <Link to="/account/orders">My orders</Link>}<button onClick={logout}>Sign out</button></div></div>
          : <><Link to="/login" className="btn ghost sm">Sign in</Link><Link to="/become-seller" className="btn sm">Sell</Link></>}
      </div></div>
      <div className="catbar"><div className="container"><NavLink to="/products" end>All products</NavLink>{categories.map(c => <NavLink key={c.slug} to={`/category/${c.slug}`}>{c.name}</NavLink>)}</div></div>
    </header></>);
}
