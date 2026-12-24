import { useState } from 'react';
import { Link, useParams, useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import { api } from '../../services/api.js';
import { payForOrder } from '../../services/payment.js';
import { useFetch } from '../../hooks/useFetch.js';
import { money, off, orderStages, pretty, dt } from '../../utils/format.js';
import { ProductGrid } from '../../components/product/ProductCard.jsx';
import ProductListing from '../../components/product/ProductListing.jsx';
import { Stars, Qty, Empty, Breadcrumbs, Loader, ErrorMessage } from '../../components/common/ui.jsx';
import { useApp } from '../../context/AppContext.jsx';

const Section = ({ title, to, items }) => items?.length ? <section className="sec"><div className="sec-h"><h2>{title}</h2>{to && <Link to={to} className="btn ghost sm">View all</Link>}</div><ProductGrid items={items} /></section> : null;
export function Home() {
  const { categories } = useApp(); const best = useFetch('/products/bestsellers'); const fresh = useFetch('/products/new-arrivals'); const feat = useFetch('/products/featured');
  const empty = !best.loading && !best.data?.length;
  return (<>
    <div className="hero"><span className="orb a" /><span className="orb b" /><span className="orb c" /><span className="hero-emoji">🛍️</span>
      <h1>Discover. Shop. Enjoy.</h1><p>Everything you need, all in one place — from trusted sellers, delivered to your door.</p><Link to="/products" className="btn">Shop the collection</Link></div>
    <section className="sec"><div className="sec-h"><h2>Shop by category</h2></div>
      <div className="cats">{categories.map(c => <Link key={c.slug} to={`/category/${c.slug}`} className="cat" style={{ background: c.color }}><span>{c.icon}</span>{c.name}</Link>)}</div></section>
    {empty && <div className="mt2"><Empty icon="🌱" title="No products yet" text="Run the seed script (npm run seed in /backend) or add products from the seller panel." /></div>}
    <Section title="Featured" to="/products" items={feat.data} />
    <section className="sec promos">
      <div className="promo" style={{ background: 'linear-gradient(120deg,#7C3AED,#2563EB)' }}><h2>Up to 40% off electronics</h2><p>Headphones, watches and speakers.</p><Link to="/category/electronics" className="btn ghost sm">Shop deals</Link></div>
      <div className="promo" style={{ background: 'linear-gradient(120deg,#DB2777,#F59E0B)' }}><h2>Fashion week sale</h2><p>Fresh styles, great prices.</p><Link to="/category/fashion" className="btn ghost sm">Explore</Link></div></section>
    <Section title="Best sellers" items={best.data?.slice(0, 4)} />
    <Section title="New arrivals" items={fresh.data?.slice(0, 4)} />
  </>);
}
export const Products = () => (<><Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'All products' }]} /><h1 style={{ marginBottom: 18 }}>All products</h1><ProductListing /></>);
export function Category() {
  const { slug } = useParams(); const { categories } = useApp(); const cat = categories.find(c => c.slug === slug);
  if (!cat) return categories.length ? <Empty icon="🧭" title="Category not found" text="That category doesn't exist." to="/products" cta="Browse all products" /> : <Loader />;
  return (<><Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: cat.name }]} />
    <div className="hero" style={{ padding: '28px 32px', marginBottom: 22 }}><h1 style={{ fontSize: '2rem' }}>{cat.icon} {cat.name}</h1><p style={{ margin: '6px 0 0' }}>Top picks in {cat.name.toLowerCase()}.</p></div>
    <div className="chips">{categories.filter(c => c.slug !== slug).map(c => <Link key={c.slug} className="chip" to={`/category/${c.slug}`}>{c.name}</Link>)}</div>
    <ProductListing key={slug} fixed={{ category: slug }} /></>);
}
export function Search() {
  const [sp] = useSearchParams(); const q = (sp.get('q') || '').trim();
  return (<><h1 style={{ marginBottom: 14 }}>Results for “{q}”</h1><ProductListing key={q} fixed={{ search: q }} /></>);
}
export function ProductDetails() {
  const { slug } = useParams(); const { data, loading, error } = useFetch(`/products/${slug}`, [slug]);
  const { addToCart, toggleWish, wishIds } = useApp(); const nav = useNavigate();
  const [qty, setQty] = useState(1); const [img, setImg] = useState(0); const [size, setSize] = useState(''); const [color, setColor] = useState(''); const [tab, setTab] = useState('desc');
  const p = data?.product; const reviews = useFetch(p ? `/reviews/product/${p.id}` : null);
  if (loading) return <Loader />;
  if (error || !p) return <Empty icon="🧭" title="Product not found" text="It may have been removed." to="/products" cta="Browse products" />;
  const views = p.images.length ? p.images.map(i => i.url) : [p.icon, '📦', '🔍']; const isUrl = views[0].startsWith('http');
  const variant = { size: size || undefined, color: color || undefined };
  const needs = (p.sizes.length && !size) || (p.colors.length && !color);
  const add = async () => { if (needs) return alert('Please choose a size / colour first'); return addToCart(p.id, qty, variant); };
  return (<>
    <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: p.categoryName, to: `/category/${p.category}` }, { label: p.name }]} />
    <div className="detail">
      <div className="gallery"><div className="main">{isUrl ? <img src={views[img]} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span>{views[img]}</span>}</div>
        <div className="thumbs">{views.map((v, i) => <button key={i} className={`thumb ${img === i ? 'on' : ''}`} onClick={() => setImg(i)}>{isUrl ? <img src={v} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 10 }} /> : v}</button>)}</div></div>
      <div>
        {p.brand && <span className="pill blue">{p.brand}</span>}<h1 style={{ margin: '10px 0' }}>{p.name}</h1><Stars rating={p.rating} count={p.reviews} />
        <div style={{ margin: '14px 0' }}><span className="price" style={{ fontSize: '1.9rem' }}>{money(p.price)}</span>{off(p) > 0 && <><span className="mrp">{money(p.mrp)}</span><span className="disc">{off(p)}% off</span></>}</div>
        {p.sizes.length > 0 && <div className="mt"><b>Size</b><div className="row mt wrap">{p.sizes.map(s => <button key={s} className={`opt ${size === s ? 'on' : ''}`} onClick={() => setSize(s)}>{s}</button>)}</div></div>}
        {p.colors.length > 0 && <div className="mt"><b>Colour</b><div className="row mt wrap">{p.colors.map(s => <button key={s} className={`opt ${color === s ? 'on' : ''}`} onClick={() => setColor(s)}>{s}</button>)}</div></div>}
        <p className="mt">{p.stock === 0 ? <span className="pill red">Out of stock</span> : p.stock < 15 ? <span className="pill amber">Only {p.stock} left</span> : <span className="pill green">In stock</span>}</p>
        <div className="row mt"><Qty value={qty} onChange={n => setQty(Math.min(n, Math.max(p.stock, 1)))} /></div>
        <div className="row mt wrap"><button className="btn" disabled={!p.stock} onClick={add}>Add to cart</button>
          <button className="btn ghost" disabled={!p.stock} onClick={async () => { if (await add()) nav('/checkout'); }}>Buy now</button>
          <button className="btn ghost" onClick={() => toggleWish(p.id)}>{wishIds.includes(p.id) ? '♥ Saved' : '♡ Wishlist'}</button></div>
        <div className="card mt2"><div>🚚 <b>Delivery</b> in 3–5 business days</div><div className="mt">↩️ <b>7-day</b> easy returns</div><div className="mt">🏬 Sold by <b>{p.seller}</b></div></div>
      </div></div>
    <div className="tabs">{[['desc', 'Description'], ['spec', 'Specifications'], ['rev', `Reviews (${p.reviews})`]].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
    {tab === 'desc' && <p style={{ maxWidth: 680 }}>{p.description || 'No description provided.'}</p>}
    {tab === 'spec' && <div className="card" style={{ maxWidth: 520 }}>{[['Brand', p.brand || '—'], ['Category', p.categoryName], ['SKU', p.sku], ...p.specs.map(s => [s.key, s.value])].map(([k, v]) => <div key={k} className="row between" style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}><span className="muted">{k}</span><b>{v}</b></div>)}</div>}
    {tab === 'rev' && (reviews.loading ? <Loader /> : reviews.data?.reviews.length ? <div className="grid2">{reviews.data.reviews.map(r => <div key={r._id} className="card"><Stars rating={r.rating} /><p className="mt">{r.comment}</p><small className="muted">{r.user?.name} · {r.verifiedPurchase ? 'Verified buyer' : ''}</small>{r.sellerReply && <p className="mt muted"><b>Seller:</b> {r.sellerReply}</p>}</div>)}</div> : <p className="muted">No reviews yet.</p>)}
    <Section title="Similar products" items={data.similar} />
  </>);
}

export function Cart() {
  const { cart, setQty, removeFromCart, toggleWish, user } = useApp(); const nav = useNavigate();
  const [code, setCode] = useState(''); const [applied, setApplied] = useState(null); const [msg, setMsg] = useState('');
  if (!user) return <Empty icon="🔐" title="Sign in to see your cart" text="Your cart is saved to your account." to="/login" cta="Sign in" />;
  if (!cart.items.length) return <Empty icon="🛒" title="Your cart is empty" text="Add something you love and it will show up here." to="/products" cta="Continue shopping" />;
  const apply = async () => { try { const c = await api.get(`/cart?coupon=${encodeURIComponent(code)}`); if (c.couponError) { setMsg(c.couponError); setApplied(null); } else { setApplied(c); setMsg(`Coupon ${c.coupon} applied`); } } catch (e) { setMsg(e.message); } };
  const v = applied || cart;
  return (<><h1 style={{ marginBottom: 18 }}>Shopping cart</h1><div className="cols">
    <div className="card">{cart.items.map(i => <div key={i.id} className="citem"><div className="pimg">{i.product.icon}</div>
      <div><Link to={`/products/${i.product.slug}`} className="pname">{i.product.name}</Link><div className="muted" style={{ fontSize: '.85rem' }}>Sold by {i.product.seller}{i.variant?.size && ` · ${i.variant.size}`}{i.variant?.color && ` · ${i.variant.color}`}</div><div className="price mt">{money(i.product.price)}</div>
        <div className="row mt"><button className="btn sm ghost" onClick={async () => { await toggleWish(i.id); removeFromCart(i.id); }}>Save for later</button><button className="btn sm danger" onClick={() => removeFromCart(i.id)}>Remove</button></div></div>
      <Qty value={i.quantity} onChange={q => { setApplied(null); setQty(i.id, q); }} /></div>)}
      {cart.issues.map((x, i) => <div key={i} className="pill amber" style={{ display: 'block', marginTop: 10 }}>{x.message}</div>)}</div>
    <div className="card sum"><h3>Order summary</h3>
      <div className="row mt"><input className="input" placeholder="Coupon (try SAVE10)" value={code} onChange={e => setCode(e.target.value)} /><button className="btn soft" onClick={apply}>Apply</button></div>{msg && <small className={applied ? '' : 'muted'} style={{ color: applied ? 'var(--ok)' : 'var(--bad)' }}>{msg}</small>}
      <div className="mt"><div><span>Subtotal</span><span>{money(v.subtotal)}</span></div>{v.discount > 0 && <div style={{ color: 'var(--ok)' }}><span>Discount</span><span>−{money(v.discount)}</span></div>}<div><span>Delivery</span><span>{v.shippingFee ? money(v.shippingFee) : 'Free'}</span></div><div className="tot"><span>Total</span><span>{money(v.total)}</span></div></div>
      <button className="btn block mt" disabled={cart.issues.length > 0} onClick={() => nav('/checkout', { state: { coupon: applied?.coupon } })}>Proceed to checkout</button><Link to="/products" className="btn ghost block mt">Continue shopping</Link></div></div></>);
}
export function Wishlist() {
  const { user, wishIds } = useApp(); const { data, loading } = useFetch(user?.role === 'customer' ? '/wishlist' : null, [wishIds.length]);
  if (!user) return <Empty icon="🔐" title="Sign in to see your wishlist" text="Saved items live in your account." to="/login" cta="Sign in" />;
  return (<><h1 style={{ marginBottom: 18 }}>My wishlist</h1>{loading ? <Loader /> : data?.items.length ? <ProductGrid items={data.items} /> : <Empty icon="💙" title="Nothing saved yet" text="Tap the heart on any product to save it here." to="/products" cta="Discover products" />}</>);
}
const blank = { fullName: '', phone: '', line1: '', city: '', state: '', postalCode: '' };
export function Checkout() {
  const { cart, user, refreshCart, toast, fail } = useApp(); const nav = useNavigate(); const loc = useLocation(); const code = loc.state?.coupon;
  const addrs = useFetch(user ? '/addresses' : null); const [sel, setSel] = useState(''); const [pay, setPay] = useState('razorpay'); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const [adding, setAdding] = useState(false); const [a, setA] = useState(blank); const preview = useFetch(user && cart.items.length ? `/cart${code ? `?coupon=${code}` : ''}` : null, [cart.items.length]);
  if (!user) return <Empty icon="🔐" title="Sign in to check out" text="We need an account to deliver your order." to="/login" cta="Sign in" />;
  if (!cart.items.length) return <Empty icon="🛒" title="Nothing to check out" text="Your cart is empty." to="/products" cta="Shop now" />;
  const list = addrs.data || []; const chosen = sel || list.find(x => x.isDefault)?._id || list[0]?._id; const v = preview.data || cart;
  const saveAddr = async e => { e.preventDefault(); setErr(''); try { const n = await api.post('/addresses', { ...a, type: 'home' }); setSel(n._id); setAdding(false); setA(blank); addrs.reload(); } catch (x) { setErr(x.message); } };
  const place = async () => {
    if (!chosen) return setErr('Please add a delivery address'); setErr(''); setBusy(true);
    try {
      const { order } = await api.post('/orders', { addressId: chosen, paymentMethod: pay, couponCode: code });
      if (pay === 'cod') { await refreshCart(); return nav(`/order-success/${order._id}`); }
      const r = await payForOrder(order._id); await refreshCart();
      if (r === 'paid') nav(`/order-success/${order._id}`); else { toast('Payment not completed. You can pay from My orders within 30 minutes.', 'error'); nav('/account/orders'); }
    } catch (e) { setErr(e.message); await refreshCart(); } finally { setBusy(false); }
  };
  return (<><h1 style={{ marginBottom: 18 }}>Checkout</h1><div className="cols"><div>
    <div className="card"><div className="row between"><h3>Delivery address</h3><button className="btn sm ghost" onClick={() => setAdding(!adding)}>{adding ? 'Cancel' : '+ New address'}</button></div>
      {adding ? <form className="mt" onSubmit={saveAddr}><div className="grid2">{[['fullName', 'Full name'], ['phone', 'Mobile (10 digits)'], ['line1', 'Address'], ['city', 'City'], ['state', 'State'], ['postalCode', 'PIN code']].map(([k, l]) => <div className="field" key={k}><label>{l}</label><input required className="input" value={a[k]} onChange={e => setA({ ...a, [k]: e.target.value })} /></div>)}</div><button className="btn">Save address</button></form>
        : addrs.loading ? <Loader /> : list.length ? <div className="mt">{list.map(x => <div key={x._id} className={`pay ${chosen === x._id ? 'on' : ''}`} onClick={() => setSel(x._id)}><input type="radio" readOnly checked={chosen === x._id} /><div><b>{x.fullName}</b> · {x.phone}<div className="muted" style={{ fontSize: '.88rem' }}>{x.line1}, {x.city}, {x.state} – {x.postalCode}</div></div></div>)}</div> : <p className="muted mt">No saved addresses yet — add one to continue.</p>}</div>
    <div className="card mt"><h3>Payment method</h3><div className="mt">{[['razorpay', '💳 Pay online (UPI, cards, netbanking) — Razorpay'], ['cod', '💵 Cash on delivery']].map(([k, l]) => <div key={k} className={`pay ${pay === k ? 'on' : ''}`} onClick={() => setPay(k)}><input type="radio" readOnly checked={pay === k} />{l}</div>)}</div></div></div>
    <div className="card sum"><h3>Order summary</h3>{v.items.map(i => <div key={i.id}><span>{i.product.icon} {i.product.name} × {i.quantity}</span><span>{money(i.lineTotal)}</span></div>)}
      {v.discount > 0 && <div style={{ color: 'var(--ok)' }}><span>Discount ({code})</span><span>−{money(v.discount)}</span></div>}<div><span>Delivery</span><span>{v.shippingFee ? money(v.shippingFee) : 'Free'}</span></div><div className="tot"><span>Payable</span><span>{money(v.total)}</span></div>
      <div className="mt"><ErrorMessage>{err}</ErrorMessage></div><button className="btn block" disabled={busy} onClick={place}>{busy ? 'Please wait…' : pay === 'cod' ? 'Place order' : `Pay ${money(v.total)}`}</button></div></div></>);
}
export function OrderSuccess() {
  const { id } = useParams(); const { data: o, loading } = useFetch(`/orders/${id}`);
  if (loading) return <Loader />;
  return <div className="success card"><div className="tick">✓</div><h1>Order confirmed!</h1><p className="muted mt">Thank you. Your order <b>{o?.orderNumber}</b> has been placed{o && <> — {money(o.totalAmount)} ({o.paymentMethod === 'cod' ? 'pay on delivery' : o.paymentStatus === 'paid' ? 'paid' : 'payment pending'})</>}. Estimated delivery in 3–5 days.</p>
    <div className="row mt2" style={{ justifyContent: 'center' }}><Link className="btn" to={`/track-order/${id}`}>Track order</Link><Link className="btn ghost" to="/products">Continue shopping</Link></div></div>;
}
export function TrackOrder() {
  const { id } = useParams(); const { data: t, loading, error } = useFetch(`/orders/${id}/tracking`);
  if (loading) return <Loader />; if (error) return <Empty icon="📦" title="Order not found" text={error.message} to="/account/orders" cta="My orders" />;
  const idx = orderStages.findIndex(([k]) => k === t.status); const cancelled = t.status === 'cancelled';
  return <div className="card" style={{ maxWidth: 620, margin: '0 auto' }}><h1>Track order {t.orderNumber}</h1><p className="muted">Payment: {pretty(t.paymentStatus)} {cancelled && '· This order was cancelled'}</p>
    <div className="timeline mt2">{orderStages.map(([k, l], i) => { const h = t.history.filter(x => x.status === k).pop(); return <div key={k} className={`tl ${!cancelled && i <= idx ? 'done' : ''}`}><i>{!cancelled && i <= idx ? '✓' : ''}</i><div><b>{l}</b><div className="muted" style={{ fontSize: '.85rem' }}>{h ? new Date(h.at).toLocaleString('en-IN') : 'Upcoming'}</div></div></div>; })}</div>
    {t.shipments.map(s => <div key={s._id} className="card mt"><b>Shipment · {pretty(s.status)}</b>{s.deliveryPartner && <div className="muted">Delivery partner: {s.deliveryPartner.name}</div>}{s.tracking.map((x, i) => <div key={i} className="muted" style={{ fontSize: '.85rem' }}>• {pretty(x.status)}{x.note && ` — ${x.note}`}</div>)}</div>)}</div>;
}
