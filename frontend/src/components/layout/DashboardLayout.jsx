import { NavLink, Outlet, Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext.jsx';
import { Logo } from './Navbar.jsx';
export default function DashboardLayout({ nav, title, base }) {
  const { user, logout } = useApp();
  return <div className="shell">
    <aside className="side-nav"><Logo />{nav.map(([to, label, icon]) => <NavLink key={to} to={to} end={to === base}>{icon}<span>{label}</span></NavLink>)}</aside>
    <div><header className="dhead"><b>{title}</b><div className="row"><Link to="/" className="btn ghost sm">View store</Link><span className="pill blue">{user?.name}</span><button className="btn ghost sm" onClick={logout}>Sign out</button></div></header><div className="dmain"><Outlet /></div></div></div>;
}
