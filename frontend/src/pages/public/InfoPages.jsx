import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Field } from '../../components/common/ui.jsx';
import { useApp } from '../../context/AppContext.jsx';
const doc = (title, paras) => () => <div className="card" style={{ maxWidth: 780, margin: '0 auto' }}><h1>{title}</h1>{paras.map(([h, t]) => <div key={h} className="mt2"><h3>{h}</h3><p className="muted mt">{t}</p></div>)}</div>;
export const About = doc('About ShopSphere', [['Our mission', 'ShopSphere connects shoppers with trusted sellers across India, with transparent pricing and reliable delivery.'], ['How the marketplace works', 'Sellers are verified by our team, products are reviewed before listing, and every order is tracked from confirmation to doorstep.']]);
export const Privacy = doc('Privacy policy', [['Data we collect', 'Account details, addresses and order history needed to fulfil your purchases.'], ['How we use it', 'To process orders, prevent fraud and improve your experience. We never sell personal data.']]);
export const Terms = doc('Terms & conditions', [['Using ShopSphere', 'By creating an account you agree to provide accurate information and to use the platform lawfully.'], ['Orders & payments', 'Prices are in INR and include applicable taxes unless stated otherwise.']]);
export const ReturnPolicy = doc('Return policy', [['7-day returns', 'Most products can be returned within 7 days of delivery if unused and in original packaging.'], ['Refunds', 'Refunds are issued to the original payment method within 5–7 business days of pickup.']]);
export const ShippingPolicy = doc('Shipping policy', [['Delivery times', 'Metro cities 2–4 days, other locations 4–7 business days.'], ['Charges', 'Free shipping on orders above ₹999. A flat ₹49 applies otherwise.']]);
export const CancellationPolicy = doc('Cancellation policy', [['Before shipping', 'Orders can be cancelled free of charge until they are marked as shipped.'], ['After shipping', 'Place a return request once the order is delivered.']]);
const faqs = [['How do I track my order?', 'Open My orders and choose Track.'], ['How can I become a seller?', 'Use Become a seller and submit your business documents for approval.'], ['What payment methods are accepted?', 'UPI, cards and cash on delivery.'], ['How long do refunds take?', '5–7 business days after the return is received.']];
export function FAQ() {
  const [o, setO] = useState(0);
  return <div style={{ maxWidth: 780, margin: '0 auto' }}><h1>Frequently asked questions</h1>{faqs.map(([q, a], i) => <div key={q} className="card mt"><button style={{ all: 'unset', cursor: 'pointer', width: '100%', display: 'flex', justifyContent: 'space-between', fontWeight: 600 }} onClick={() => setO(o === i ? -1 : i)}>{q}<span>{o === i ? '−' : '+'}</span></button>{o === i && <p className="muted mt">{a}</p>}</div>)}</div>;
}
export function Contact() {
  const { toast } = useApp();
  return <div className="cols"><div className="card"><h1>Contact us</h1><form className="mt2" onSubmit={e => { e.preventDefault(); toast('Message sent'); e.target.reset(); }}><div className="grid2"><Field label="Name" required /><Field label="Email" type="email" required /></div><Field label="Message"><textarea className="input" rows={5} required /></Field><button className="btn">Send message</button></form></div>
    <div className="card"><h3>Support</h3><p className="mt">📧 support@shopsphere.example</p><p className="mt">📞 1800-000-000 (9am–9pm)</p><p className="mt">📍 Nashik, Maharashtra</p></div></div>;
}
const Err = (code, t, d) => () => <div className="err"><h1>{code}</h1><h2>{t}</h2><p className="muted mt">{d}</p><Link to="/" className="btn mt2">Return home</Link></div>;
export const NotFound = Err('404', 'Page not found', 'The page you are looking for does not exist.');
export const Unauthorized = Err('403', 'Access denied', 'Your account does not have permission to view this page.');
export const ServerError = Err('500', 'Something went wrong', 'An unexpected error occurred. Please try again shortly.');
