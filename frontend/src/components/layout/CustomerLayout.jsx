import { Outlet } from 'react-router-dom';
import Navbar from './Navbar.jsx'; import Footer from './Footer.jsx';
export default function CustomerLayout() { return <><Navbar /><main className="page"><div className="container"><Outlet /></div></main><Footer /></>; }
