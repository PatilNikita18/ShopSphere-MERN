import { NavLink, Outlet } from 'react-router-dom';
const links = [['/account', 'Dashboard', true], ['/account/profile', 'My profile'], ['/account/addresses', 'Addresses'], ['/account/orders', 'My orders'], ['/account/returns', 'Returns & refunds'], ['/account/reviews', 'My reviews'], ['/account/notifications', 'Notifications'], ['/account/support', 'Help & support']];
export default function AccountLayout() {
  return <div className="acc"><nav className="card">{links.map(([to, l, end]) => <NavLink key={to} to={to} end={end}>{l}</NavLink>)}</nav><section><Outlet /></section></div>;
}
