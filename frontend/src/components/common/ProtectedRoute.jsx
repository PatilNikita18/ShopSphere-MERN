import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useApp } from '../../context/AppContext.jsx';
import { Loader } from './ui.jsx';
// NOTE: this only improves the UX. The backend enforces every permission.
export function ProtectedRoute() {
  const { user, booting } = useApp(); const loc = useLocation();
  if (booting) return <Loader />;
  return user ? <Outlet /> : <Navigate to="/login" state={{ from: loc.pathname }} replace />;
}
export function RoleProtectedRoute({ role }) {
  const { user, booting } = useApp(); const loc = useLocation();
  if (booting) return <Loader />;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  return user.role === role ? <Outlet /> : <Navigate to="/unauthorized" replace />;
}
