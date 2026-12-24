import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
export const Stars = ({ rating, count }) => (
  <span className="stars">{'★'.repeat(Math.round(rating))}{'☆'.repeat(5 - Math.round(rating))}<small>{rating}{count != null && ` (${count.toLocaleString('en-IN')})`}</small></span>
);
export const Qty = ({ value, onChange }) => (
  <div className="qty"><button aria-label="Decrease" onClick={() => onChange(Math.max(1, value - 1))}>−</button><span>{value}</span><button aria-label="Increase" onClick={() => onChange(value + 1)}>+</button></div>
);
export const Empty = ({ icon = '🛍️', title, text, to, cta }) => (
  <div className="empty card"><div className="big">{icon}</div><h2>{title}</h2><p>{text}</p>{to && <Link to={to} className="btn">{cta}</Link>}</div>
);
export const Loader = () => <div className="spinner" role="status" aria-label="Loading" />;
export const ErrorMessage = ({ children }) => children ? <div className="pill red" style={{ display: 'block', padding: '8px 12px', marginBottom: 12 }}>{children}</div> : null;
const tone = s => {
  const v = String(s).toLowerCase();
  if (/(deliver|approved|active|paid|success|completed|resolved|verified|published|in stock|open)/.test(v) && !/un/.test(v)) return 'green';
  if (/(pending|processing|review|packed|low|in transit|hold)/.test(v)) return 'amber';
  if (/(cancel|reject|block|fail|out of|refunded|suspend)/.test(v)) return 'red';
  if (/(ship|out for|assigned|new)/.test(v)) return 'blue';
  return 'gray';
};
export const StatusBadge = ({ status }) => <span className={`pill ${tone(status)}`}>{status}</span>;
export const StatCard = ({ icon, label, value }) => (
  <div className="card stat"><div className="ic">{icon}</div><div><b>{value}</b><span className="muted">{label}</span></div></div>
);
export const Modal = ({ open, title, onClose, children }) => !open ? null : (
  <div className="modal-bg" onClick={onClose}><div className="modal" role="dialog" aria-label={title} onClick={e => e.stopPropagation()}>
    <div className="row between"><h2>{title}</h2><button className="ibtn" onClick={onClose} aria-label="Close">✕</button></div><div className="mt">{children}</div></div></div>
);
export const Field = ({ label, children, ...p }) => (
  <div className="field"><label>{label}</label>{children || <input className="input" {...p} />}</div>
);
export function DataTable({ columns, rows, pageSize = 8, searchable = true, actions }) {
  const [q, setQ] = useState(''); const [page, setPage] = useState(1);
  const filtered = useMemo(() => rows.filter(r => !q || Object.values(r).join(' ').toLowerCase().includes(q.toLowerCase())), [rows, q]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const slice = filtered.slice((page - 1) * pageSize, page * pageSize);
  return (<div>
    {searchable && <input className="input" style={{ maxWidth: 320, marginBottom: 14 }} placeholder="Search…" value={q} onChange={e => { setQ(e.target.value); setPage(1); }} />}
    <div className="tbl-w"><table><thead><tr>{columns.map(c => <th key={c.key}>{c.label}</th>)}{actions && <th>Actions</th>}</tr></thead>
      <tbody>{slice.length ? slice.map((r, i) => <tr key={i}>{columns.map(c => <td key={c.key}>{c.badge ? <StatusBadge status={r[c.key]} /> : r[c.key]}</td>)}{actions && <td><div className="row">{actions.map(a => <button key={a} className={`btn sm ${a === 'Reject' || a === 'Delete' || a === 'Block' ? 'danger' : 'soft'}`} onClick={() => window.dispatchEvent(new CustomEvent('ss-action', { detail: `${a} · ${r[columns[0].key]}` }))}>{a}</button>)}</div></td>}</tr>)
        : <tr><td colSpan={columns.length + 1} className="muted" style={{ textAlign: 'center', padding: 30 }}>No matching records.</td></tr>}</tbody></table></div>
    {pages > 1 && <div className="pager">{Array.from({ length: pages }, (_, i) => <button key={i} className={page === i + 1 ? 'on' : ''} onClick={() => setPage(i + 1)}>{i + 1}</button>)}</div>}
  </div>);
}
export const Pagination = ({ page, pages, onChange }) => pages > 1 && (
  <div className="pager">{Array.from({ length: pages }, (_, i) => <button key={i} className={page === i + 1 ? 'on' : ''} onClick={() => onChange(i + 1)}>{i + 1}</button>)}</div>
);
export const Breadcrumbs = ({ items }) => (
  <div className="crumbs">{items.map((it, i) => <span key={i}>{it.to ? <Link to={it.to}>{it.label}</Link> : <b>{it.label}</b>}{i < items.length - 1 && ' / '}</span>)}</div>
);
