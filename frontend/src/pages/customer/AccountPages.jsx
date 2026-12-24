import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../services/api.js';
import { payForOrder } from '../../services/payment.js';
import { useFetch } from '../../hooks/useFetch.js';
import { useApp } from '../../context/AppContext.jsx';
import { money, pretty, dt } from '../../utils/format.js';
import { StatCard, StatusBadge, Field, Empty, Modal, Loader, ErrorMessage } from '../../components/common/ui.jsx';

export function AccDashboard() {
  const { user, wishIds } = useApp(); const { data, loading } = useFetch('/orders?limit=50'); const un = useFetch('/notifications/unread-count');
  if (loading) return <Loader />; const orders = data?.orders || [];
  return <div><h1>Welcome back, {user?.name?.split(' ')[0]} 👋</h1>{user && !user.isEmailVerified && <div className="pill amber" style={{ display: 'block', padding: 10, marginTop: 12 }}>Your email isn't verified yet. <Link to="/verify-email" style={{ textDecoration: 'underline' }}>Verify now</Link></div>}
    <div className="stats mt"><StatCard icon="📦" label="Total orders" value={data?.pagination.total ?? 0} /><StatCard icon="🚚" label="Pending deliveries" value={orders.filter(o => !['delivered', 'cancelled'].includes(o.orderStatus)).length} /><StatCard icon="♡" label="Wishlist items" value={wishIds.length} /><StatCard icon="🔔" label="Unread notifications" value={un.data?.count ?? 0} /></div>
    <div className="card"><div className="row between"><h3>Recent orders</h3><Link to="/account/orders" className="btn ghost sm">View all</Link></div>
      {orders.slice(0, 3).map(o => <div key={o._id} className="row between" style={{ padding: '12px 0', borderBottom: '1px solid var(--line)' }}><div><b>{o.orderNumber}</b><div className="muted" style={{ fontSize: '.85rem' }}>{dt(o.createdAt)}</div></div><StatusBadge status={pretty(o.orderStatus)} /><b>{money(o.totalAmount)}</b></div>)}{!orders.length && <p className="muted mt">No orders yet.</p>}</div></div>;
}
export function Profile() {
  const { user, setUser, toast, fail } = useApp(); const [name, setName] = useState(user?.name || ''); const [phone, setPhone] = useState(user?.phone || ''); const [pw, setPw] = useState({ currentPassword: '', newPassword: '' }); const sessions = useFetch('/auth/sessions');
  return <div className="card"><h2>My profile</h2>
    <form className="mt2" onSubmit={async e => { e.preventDefault(); try { const u = await api.patch('/users/me', { name, phone }); setUser(u); toast('Profile updated'); } catch (x) { fail(x); } }}><div className="grid2"><Field label="Name" value={name} onChange={e => setName(e.target.value)} /><Field label="Mobile" value={phone} onChange={e => setPhone(e.target.value)} /><Field label="Email" value={user?.email} disabled /></div><button className="btn">Save profile</button></form>
    <h3 className="mt2">Change password</h3><form className="mt" onSubmit={async e => { e.preventDefault(); try { await api.patch('/auth/change-password', pw); toast('Password changed'); setPw({ currentPassword: '', newPassword: '' }); } catch (x) { fail(x); } }}><div className="grid2"><Field label="Current password" type="password" value={pw.currentPassword} onChange={e => setPw({ ...pw, currentPassword: e.target.value })} /><Field label="New password" type="password" value={pw.newPassword} onChange={e => setPw({ ...pw, newPassword: e.target.value })} /></div><button className="btn ghost">Update password</button></form>
    <h3 className="mt2">Active sessions</h3>{(sessions.data || []).map(s => <div key={s.id} className="row between" style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}><span style={{ fontSize: '.88rem' }}>{(s.userAgent || 'Unknown device').slice(0, 60)} {s.current && <span className="pill green">This device</span>}</span>{!s.current && <button className="btn sm danger" onClick={() => api.del(`/auth/sessions/${s.id}`).then(sessions.reload).catch(fail)}>Revoke</button>}</div>)}</div>;
}
const blank = { fullName: '', phone: '', line1: '', city: '', state: '', postalCode: '', type: 'home' };
export function Addresses() {
  const { data, loading, reload } = useFetch('/addresses'); const { toast, fail } = useApp(); const [open, setOpen] = useState(false); const [a, setA] = useState(blank); const [err, setErr] = useState('');
  return <div><div className="row between"><h2>My addresses</h2><button className="btn" onClick={() => setOpen(true)}>+ Add address</button></div>
    {loading ? <Loader /> : <div className="grid2 mt">{data.map(x => <div key={x._id} className="card"><div className="row between"><span className="pill blue">{pretty(x.type)}</span>{x.isDefault && <span className="pill green">Default</span>}</div><p className="mt"><b>{x.fullName}</b> · {x.phone}<br />{x.line1}, {x.city}, {x.state} – {x.postalCode}</p>
      <div className="row mt">{!x.isDefault && <button className="btn sm soft" onClick={() => api.patch(`/addresses/${x._id}/default`).then(reload).catch(fail)}>Set default</button>}<button className="btn sm danger" onClick={() => api.del(`/addresses/${x._id}`).then(() => { toast('Address deleted'); reload(); }).catch(fail)}>Delete</button></div></div>)}{!data.length && <p className="muted">No addresses saved.</p>}</div>}
    <Modal open={open} title="Add address" onClose={() => setOpen(false)}><form onSubmit={async e => { e.preventDefault(); setErr(''); try { await api.post('/addresses', a); setOpen(false); setA(blank); toast('Address added'); reload(); } catch (x) { setErr(x.message); } }}><ErrorMessage>{err}</ErrorMessage>
      {[['fullName', 'Full name'], ['phone', 'Mobile (10 digits)'], ['line1', 'Address'], ['city', 'City'], ['state', 'State'], ['postalCode', 'PIN code']].map(([k, l]) => <Field key={k} label={l} required value={a[k]} onChange={e => setA({ ...a, [k]: e.target.value })} />)}
      <Field label="Type"><select className="input" value={a.type} onChange={e => setA({ ...a, type: e.target.value })}><option value="home">Home</option><option value="office">Office</option><option value="other">Other</option></select></Field><button className="btn block">Save address</button></form></Modal></div>;
}
export function Orders() {
  const [s, setS] = useState(''); const { data, loading, reload } = useFetch(`/orders?limit=30${s ? `&status=${s}` : ''}`, [s]); const { toast, fail } = useApp();
  const act = async (fn, msg) => { try { await fn(); if (msg) toast(msg); reload(); } catch (e) { fail(e); } };
  const pay = o => act(async () => { const r = await payForOrder(o._id); if (r === 'dismissed') toast('Payment not completed', 'error'); }, null);
  return <div><h2>My orders</h2><div className="chips">{[['', 'All'], ['confirmed', 'Confirmed'], ['shipped', 'Shipped'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled']].map(([k, l]) => <button key={k} className="chip" style={{ opacity: s === k ? 1 : .55 }} onClick={() => setS(k)}>{l}</button>)}</div>
    {loading ? <Loader /> : data.orders.length ? data.orders.map(o => <div key={o._id} className="card mt"><div className="row between wrap"><div><b>{o.orderNumber}</b> <span className="muted">· {dt(o.createdAt)}</span></div><StatusBadge status={pretty(o.orderStatus)} /><b>{money(o.totalAmount)}</b></div>
      <div className="row mt wrap">{o.items.map((i, k) => <span key={k} className="pill gray">{i.icon} {i.name} × {i.quantity}</span>)}</div>
      <div className="row mt wrap"><Link to={`/account/orders/${o._id}`} className="btn sm soft">View details</Link><Link to={`/track-order/${o._id}`} className="btn sm ghost">Track</Link>
        {o.paymentMethod === 'razorpay' && o.paymentStatus === 'pending' && o.orderStatus === 'pending' && <button className="btn sm" onClick={() => pay(o)}>Pay now</button>}
        {['pending', 'confirmed', 'processing'].includes(o.orderStatus) && <button className="btn sm danger" onClick={() => window.confirm('Cancel this order?') && act(() => api.post(`/orders/${o._id}/cancel`), 'Order cancelled')}>Cancel</button>}
        {o.orderStatus === 'delivered' && <Link to="/account/returns" className="btn sm ghost">Return</Link>}<button className="btn sm ghost" onClick={() => act(() => api.post(`/orders/${o._id}/reorder`), 'Items added to cart')}>Reorder</button></div></div>)
      : <Empty icon="📦" title="No orders here" text="Orders matching this filter will appear here." to="/products" cta="Start shopping" />}</div>;
}
export function OrderDetails() {
  const { id } = useParams(); const { data: o, loading, error } = useFetch(`/orders/${id}`);
  if (loading) return <Loader />; if (error) return <Empty icon="📦" title="Order not found" text={error.message} to="/account/orders" cta="Back to orders" />;
  const a = o.shippingAddress;
  return <div className="card"><div className="row between wrap"><h2>Order {o.orderNumber}</h2><StatusBadge status={pretty(o.orderStatus)} /></div><p className="muted">Placed on {dt(o.createdAt)} · {o.paymentMethod === 'cod' ? 'Cash on delivery' : 'Online payment'} ({pretty(o.paymentStatus)})</p>
    {o.items.map((i, k) => <div key={k} className="row between" style={{ padding: '12px 0', borderBottom: '1px solid var(--line)' }}><span>{i.icon} {i.name} × {i.quantity}</span><b>{money(i.subtotal)}</b></div>)}
    <div className="sum mt"><div><span>Subtotal</span><span>{money(o.subtotal)}</span></div>{o.discount > 0 && <div><span>Discount</span><span>−{money(o.discount)}</span></div>}<div><span>Delivery</span><span>{o.shippingFee ? money(o.shippingFee) : 'Free'}</span></div><div className="tot"><span>Total</span><span>{money(o.totalAmount)}</span></div></div>
    <p className="mt muted">Shipping to: {a.fullName}, {a.line1}, {a.city}, {a.state} – {a.postalCode}</p><div className="row mt wrap"><button className="btn" onClick={() => window.print()}>Print invoice</button><Link to={`/track-order/${o._id}`} className="btn ghost">Track order</Link></div></div>;
}
export function Returns() {
  const orders = useFetch('/orders?status=delivered&limit=30'); const rets = useFetch('/returns'); const refs = useFetch('/refunds'); const { toast } = useApp(); const [f, setF] = useState({ key: '', reason: 'Damaged product', description: '' }); const [err, setErr] = useState('');
  const options = (orders.data?.orders || []).flatMap(o => o.items.map(i => ({ key: `${o._id}|${i.product}`, label: `${o.orderNumber} — ${i.name}` })));
  return <div><h2>Returns & refunds</h2><div className="card mt"><h3>Request a return</h3><form className="mt" onSubmit={async e => { e.preventDefault(); setErr(''); const [orderId, productId] = f.key.split('|'); try { await api.post('/returns', { orderId, productId, reason: f.reason, description: f.description || undefined }); toast('Return request submitted'); rets.reload(); setF({ ...f, key: '', description: '' }); } catch (x) { setErr(x.message); } }}><ErrorMessage>{err}</ErrorMessage>
    <div className="grid2"><Field label="Delivered item"><select className="input" required value={f.key} onChange={e => setF({ ...f, key: e.target.value })}><option value="">Select…</option>{options.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}</select></Field>
      <Field label="Reason"><select className="input" value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })}><option>Damaged product</option><option>Wrong item</option><option>Not as described</option><option>Size / fit issue</option></select></Field></div>
    <Field label="Description"><textarea className="input" rows={3} value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></Field><button className="btn">Submit request</button></form></div>
    <div className="card mt"><h3>Return requests</h3>{(rets.data || []).map(r => <div key={r._id} className="row between" style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}><span>{r.order?.orderNumber} — {r.product?.name}</span><StatusBadge status={pretty(r.status)} /></div>)}{!rets.data?.length && <p className="muted mt">No return requests.</p>}</div>
    <div className="card mt"><h3>Refunds</h3>{(refs.data || []).map(r => <div key={r._id} className="row between" style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}><span>{r.order?.orderNumber} · {money(r.amount)}</span><StatusBadge status={pretty(r.status)} /></div>)}{!refs.data?.length && <p className="muted mt">No refunds.</p>}</div></div>;
}
export function Reviews() {
  const { data, reload } = useFetch('/reviews/mine'); const { toast, fail } = useApp(); const [form, setForm] = useState({});
  return <div><h2>My reviews</h2>
    {data?.pending.length > 0 && <div className="card mt"><h3>Waiting for your review</h3>{data.pending.map(p => { const f = form[p.productId] || { rating: 5, comment: '' }; const set = patch => setForm({ ...form, [p.productId]: { ...f, ...patch } }); return <div key={p.productId} style={{ padding: '14px 0', borderBottom: '1px solid var(--line)' }}><b>{p.icon} {p.name}</b>
      <div className="row mt">{[1, 2, 3, 4, 5].map(n => <button key={n} className="ibtn" style={{ color: n <= f.rating ? '#F59E0B' : '#CBD5E1' }} onClick={() => set({ rating: n })} aria-label={`${n} stars`}>★</button>)}</div>
      <textarea className="input mt" rows={2} placeholder="Share your experience" value={f.comment} onChange={e => set({ comment: e.target.value })} /><button className="btn sm mt" onClick={() => api.post('/reviews', { productId: p.productId, rating: f.rating, comment: f.comment || undefined }).then(() => { toast('Review submitted'); reload(); }).catch(fail)}>Submit review</button></div>; })}</div>}
    <div className="card mt"><h3>Submitted</h3>{(data?.reviews || []).map(r => <div key={r._id} className="row between" style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}><span>⭐ {r.rating} — {r.product?.name}: “{r.comment}”</span><button className="btn sm danger" onClick={() => api.del(`/reviews/${r._id}`).then(reload).catch(fail)}>Delete</button></div>)}{!data?.reviews.length && <p className="muted mt">No reviews yet.</p>}</div></div>;
}
export function Notifications() {
  const { data, reload } = useFetch('/notifications?limit=30'); const { fail } = useApp();
  return <div><div className="row between"><h2>Notifications</h2><button className="btn sm ghost" onClick={() => api.patch('/notifications/read-all').then(reload).catch(fail)}>Mark all read</button></div>
    {data?.items.map(n => <div key={n._id} className="card mt row" style={{ borderLeft: n.isRead ? undefined : '4px solid var(--primary)' }}><div className="grow"><b>{n.title}</b><div className="muted" style={{ fontSize: '.9rem' }}>{n.message}</div><small className="muted">{new Date(n.createdAt).toLocaleString('en-IN')}</small></div>{!n.isRead && <button className="btn sm soft" onClick={() => api.patch(`/notifications/${n._id}/read`).then(reload).catch(fail)}>Mark read</button>}</div>)}{data && !data.items.length && <Empty icon="🔔" title="All caught up" text="New updates will appear here." />}</div>;
}
export function Support() {
  const { data, reload } = useFetch('/support/tickets'); const { toast, fail } = useApp(); const [f, setF] = useState({ category: 'Order issue', subject: '', message: '' });
  return <div><h2>Help & support</h2><div className="card mt"><h3>Create a ticket</h3><form className="mt" onSubmit={async e => { e.preventDefault(); try { await api.post('/support/tickets', f); toast('Ticket created'); setF({ ...f, subject: '', message: '' }); reload(); } catch (x) { fail(x); } }}>
    <div className="grid2"><Field label="Category"><select className="input" value={f.category} onChange={e => setF({ ...f, category: e.target.value })}><option>Order issue</option><option>Payment</option><option>Account</option></select></Field><Field label="Subject" required value={f.subject} onChange={e => setF({ ...f, subject: e.target.value })} /></div>
    <Field label="Describe the issue"><textarea className="input" rows={4} required value={f.message} onChange={e => setF({ ...f, message: e.target.value })} /></Field><button className="btn">Submit ticket</button></form></div>
    <div className="card mt"><h3>Your tickets</h3>{(data || []).map(t => <div key={t._id} style={{ padding: '12px 0', borderBottom: '1px solid var(--line)' }}><div className="row between"><b>{t.subject}</b><StatusBadge status={pretty(t.status)} /></div>{t.messages.slice(-2).map((m, i) => <div key={i} className="muted" style={{ fontSize: '.88rem' }}>{m.role === 'admin' ? 'Support' : 'You'}: {m.text}</div>)}</div>)}{!data?.length && <p className="muted mt">No tickets yet.</p>}</div><p className="mt"><Link to="/faq" style={{ color: 'var(--primary)', fontWeight: 600 }}>Browse FAQs</Link></p></div>;
}
