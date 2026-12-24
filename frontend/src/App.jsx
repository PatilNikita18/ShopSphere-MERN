import AppRoutes from './routes/AppRoutes.jsx';
import { useApp } from './context/AppContext.jsx';
export default function App() {
  const { toasts } = useApp();
  return (<>
    <AppRoutes />
    <div className="toasts">{toasts.map(t => <div key={t.id} className={`toast ${t.type}`}>{t.msg}</div>)}</div>
  </>);
}
