import { useEffect, useState } from 'react';
import { Link, useNavigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import AuthLayout from '../../components/layout/AuthLayout.jsx';
import { Field, ErrorMessage, Loader } from '../../components/common/ui.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { api } from '../../services/api.js';
import { useFetch } from '../../hooks/useFetch.js';
import { pretty } from '../../utils/format.js';

export function Login() {
  const { login } = useApp(); const nav = useNavigate(); const loc = useLocation(); const [f, setF] = useState({ id: '', pw: '' }); const [show, setShow] = useState(false); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async e => { e.preventDefault(); setErr(''); setBusy(true); try { const to = await login(f.id.trim(), f.pw); nav(loc.state?.from || to, { replace: true }); } catch (x) { setErr(x.message); } finally { setBusy(false); } };
  return <AuthLayout title="Welcome back" sub="Sign in to continue shopping."><form onSubmit={go}><ErrorMessage>{err}</ErrorMessage>
    <Field label="Email or phone" required value={f.id} onChange={e => setF({ ...f, id: e.target.value })} autoComplete="username" />
    <Field label="Password" type={show ? 'text' : 'password'} required value={f.pw} onChange={e => setF({ ...f, pw: e.target.value })} autoComplete="current-password" />
    <div className="row between" style={{ fontSize: '.88rem', marginBottom: 14 }}><label className="row"><input type="checkbox" onChange={e => setShow(e.target.checked)} /> Show password</label><Link to="/forgot-password" style={{ color: 'var(--primary)' }}>Forgot password?</Link></div>
    <button className="btn block" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button><p className="muted mt">New here? <Link to="/register" style={{ color: 'var(--primary)', fontWeight: 600 }}>Create an account</Link></p></form></AuthLayout>;
}
export function Register() {
  const { register } = useApp(); const nav = useNavigate(); const [f, setF] = useState({ name: '', email: '', phone: '', password: '', confirmPassword: '', terms: false }); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const s = k => e => setF({ ...f, [k]: e.target.value });
  const go = async e => { e.preventDefault(); setErr(''); setBusy(true); try { await register(f); nav('/verify-email'); } catch (x) { setErr(x.message); } finally { setBusy(false); } };
  return <AuthLayout title="Create your account" sub="Join ShopSphere in under a minute." emoji="✨"><form onSubmit={go}><ErrorMessage>{err}</ErrorMessage>
    <Field label="Full name" required value={f.name} onChange={s('name')} /><div className="grid2"><Field label="Email" type="email" required value={f.email} onChange={s('email')} /><Field label="Mobile (10 digits)" required value={f.phone} onChange={s('phone')} /></div>
    <div className="grid2"><Field label="Password (8+ chars, letter & number)" type="password" required value={f.password} onChange={s('password')} /><Field label="Confirm password" type="password" required value={f.confirmPassword} onChange={s('confirmPassword')} /></div>
    <label className="row" style={{ marginBottom: 14, fontSize: '.9rem' }}><input type="checkbox" onChange={e => setF({ ...f, terms: e.target.checked })} /> I accept the <Link to="/terms" style={{ color: 'var(--primary)' }}>Terms & Conditions</Link></label>
    <button className="btn block" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button><p className="muted mt">Already registered? <Link to="/login" style={{ color: 'var(--primary)', fontWeight: 600 }}>Sign in</Link></p></form></AuthLayout>;
}
export function ForgotPassword() {
  const [sent, setSent] = useState(false); const [email, setEmail] = useState(''); const [err, setErr] = useState('');
  return <AuthLayout title="Forgot password?" sub="We'll email you a reset link." emoji="🔑">{sent ? <div className="pill green" style={{ display: 'block', padding: 14 }}>If that email exists, a reset link is on its way. (In development the link is printed in the backend terminal.)</div> : <form onSubmit={async e => { e.preventDefault(); try { await api.post('/auth/forgot-password', { email }); setSent(true); } catch (x) { setErr(x.message); } }}><ErrorMessage>{err}</ErrorMessage><Field label="Email" type="email" required value={email} onChange={e => setEmail(e.target.value)} /><button className="btn block">Send reset link</button></form>}</AuthLayout>;
}
export function ResetPassword() {
  const { token } = useParams(); const nav = useNavigate(); const { toast } = useApp(); const [a, setA] = useState(''); const [b, setB] = useState(''); const [err, setErr] = useState('');
  return <AuthLayout title="Set a new password" sub="Choose something you haven't used before." emoji="🔒"><form onSubmit={async e => { e.preventDefault(); if (a !== b) return setErr('Passwords do not match'); try { await api.post('/auth/reset-password', { token, password: a }); toast('Password updated. Please sign in.'); nav('/login'); } catch (x) { setErr(x.message); } }}><ErrorMessage>{err}</ErrorMessage>
    <Field label="New password" type="password" required value={a} onChange={e => setA(e.target.value)} /><Field label="Confirm password" type="password" required value={b} onChange={e => setB(e.target.value)} /><button className="btn block">Update password</button></form></AuthLayout>;
}
export function VerifyEmail() {
  const [sp] = useSearchParams(); const token = sp.get('token'); const { user, setUser, toast, fail } = useApp(); const [state, setState] = useState(token ? 'checking' : 'idle');
  useEffect(() => { if (token) api.post('/auth/verify-email', { token }).then(() => { setState('ok'); if (user) setUser({ ...user, isEmailVerified: true }); }).catch(() => setState('bad')); }, [token]); // eslint-disable-line
  return <AuthLayout title="Verify your email" sub="Confirm your email address to secure your account." emoji="📧">
    {state === 'checking' && <Loader />}{state === 'ok' && <div className="pill green" style={{ display: 'block', padding: 12 }}>Your email is verified. ✔</div>}{state === 'bad' && <div className="pill red" style={{ display: 'block', padding: 12 }}>This link is invalid or has expired.</div>}
    {state === 'idle' && <div className="pill amber" style={{ display: 'block', padding: 12 }}>We sent a verification link to your email. (In development it is printed in the backend terminal.)</div>}
    {user && !user.isEmailVerified && state !== 'ok' && <button className="btn ghost block mt" onClick={() => api.post('/auth/resend-verification').then(() => toast('Verification email sent')).catch(fail)}>Resend link</button>}
    <Link to="/" className="btn soft block mt">Continue to store</Link></AuthLayout>;
}
export function BecomeSeller() {
  const { user, toast } = useApp(); const app = useFetch(user ? '/sellers/application' : null); const [f, setF] = useState({}); const [err, setErr] = useState(''); const [done, setDone] = useState(false);
  const s = k => e => setF({ ...f, [k]: e.target.value });
  const submit = async e => { e.preventDefault(); setErr('');
    try { await api.post('/sellers/register', { businessName: f.businessName, storeName: f.storeName, email: f.email, phone: f.phone, gstNumber: f.gstNumber, panNumber: f.panNumber, description: f.description, address: { line1: f.line1, city: f.city, state: f.state, postalCode: f.postalCode } }); toast('Application submitted for admin approval'); setDone(true); app.reload(); } catch (x) { setErr(x.message); } };
  const existing = app.data;
  return <div><div className="hero" style={{ marginBottom: 24 }}><h1>Sell on ShopSphere</h1><p>Reach shoppers across India. Apply, get approved, list products and get paid.</p></div>
    <div className="cols"><div className="card">{!user ? <><h2>Sign in first</h2><p className="muted mt">Create a customer account, then apply to become a seller.</p><Link to="/login" className="btn mt">Sign in</Link></>
      : user.role === 'seller' ? <><h2>You're already a seller 🎉</h2><Link to="/seller" className="btn mt">Open seller panel</Link></>
      : existing || done ? <><h2>Your application</h2><p className="mt">Status: <span className="pill amber">{pretty(existing?.status || 'pending')}</span></p>{existing?.rejectionReason && <p className="muted mt">Reason: {existing.rejectionReason}</p>}<p className="muted mt">We'll notify you once an admin reviews it.</p></>
      : user.role !== 'customer' ? <p>Only customer accounts can apply.</p>
      : <><h2>Seller registration</h2><form className="mt" onSubmit={submit}><ErrorMessage>{err}</ErrorMessage>
        <div className="grid2"><Field label="Business name" required onChange={s('businessName')} /><Field label="Store name" required onChange={s('storeName')} /><Field label="Business email" type="email" onChange={s('email')} /><Field label="Mobile (10 digits)" onChange={s('phone')} /></div>
        <div className="grid2"><Field label="Address" required onChange={s('line1')} /><Field label="City" required onChange={s('city')} /><Field label="State" required onChange={s('state')} /><Field label="PIN code" required onChange={s('postalCode')} /><Field label="GST number (optional)" onChange={s('gstNumber')} /><Field label="PAN number" onChange={s('panNumber')} /></div>
        <Field label="About your store"><textarea className="input" rows={3} onChange={s('description')} /></Field><button className="btn">Submit application</button></form></>}</div>
      <div className="card"><h3>How it works</h3>{['Apply with your business details', 'Admin reviews & approves', 'List products (admin approval)', 'Ship orders & get paid'].map((x, i) => <div key={i} className="row mt"><span className="pill blue">{i + 1}</span>{x}</div>)}</div></div></div>;
}
