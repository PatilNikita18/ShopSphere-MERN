import { api } from './api.js';
export function loadRazorpay() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = resolve;
    s.onerror = () => reject(new Error('Could not load Razorpay. Check your internet connection.')); document.body.appendChild(s);
  });
}
/** Resolves 'paid' | 'dismissed'. The server (not the browser) decides whether the payment is valid. */
export async function payForOrder(orderId) {
  await loadRazorpay();
  const d = await api.post('/payments/create-order', { orderId });
  return new Promise((resolve, reject) => {
    let settled = false; const done = (fn, v) => { if (!settled) { settled = true; fn(v); } };
    const rz = new window.Razorpay({
      key: d.keyId, amount: d.amount, currency: d.currency, order_id: d.razorpayOrderId, name: 'ShopSphere', description: `Order ${d.orderNumber}`, prefill: d.prefill, theme: { color: '#2563EB' },
      handler: async resp => { try { await api.post('/payments/verify', resp); done(resolve, 'paid'); } catch (e) { done(reject, e); } },
      modal: { ondismiss: () => done(resolve, 'dismissed') },
    });
    rz.open();
  });
}
