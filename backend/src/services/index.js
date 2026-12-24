import nodemailer from 'nodemailer';
import { env, rzpConfigured } from '../config/env.js';
import { rzp } from '../config/razorpay.js';
import { Setting, Notification, Cart, Coupon, CouponUsage, Order, SellerOrder, Product, InventoryLog, Payment, Refund, ORDER_STATUS, User } from '../models/index.js';

/* ---------- email (prints to console when SMTP is not configured) ---------- */
const transport = env.smtp.host ? nodemailer.createTransport({ host: env.smtp.host, port: env.smtp.port, secure: env.smtp.port === 465, auth: { user: env.smtp.user, pass: env.smtp.pass } }) : null;
export async function sendMail(to, subject, text) {
  if (!transport) return console.log(`\n📧 [DEV EMAIL] to: ${to}\n   subject: ${subject}\n   ${text}\n`);
  try { await transport.sendMail({ from: env.mailFrom, to, subject, text }); } catch (e) { console.error('Email failed:', e.message); }
}
export const notify = async (user, title, message, link, type = 'info') => { try { await Notification.create({ user, title, message, link, type }); } catch (e) { console.error('notify failed', e.message); } };

/* ---------- settings (cached 30s) ---------- */
const cache = new Map();
export async function getSetting(key, fallback) {
  const hit = cache.get(key); if (hit && Date.now() - hit.t < 30000) return hit.v;
  const s = await Setting.findOne({ key }).lean(); const v = s ? s.value : fallback; cache.set(key, { v, t: Date.now() }); return v;
}
export const clearSettingsCache = () => cache.clear();

/* ---------- cart pricing: the server is the ONLY source of prices ---------- */
export async function calcCart(userId, code) {
  const cart = await Cart.findOne({ user: userId }).populate('items.product');
  const lines = [], issues = [];
  for (const it of cart?.items || []) {
    const p = it.product;
    if (!p || p.status !== 'approved') { issues.push({ product: String(p?._id || ''), message: 'A product in your cart is no longer available' }); continue; }
    if (it.quantity > p.stock) issues.push({ product: String(p._id), message: p.stock ? `Only ${p.stock} left of ${p.name}` : `${p.name} is out of stock` });
    lines.push({ product: p, quantity: it.quantity, variant: it.variant, unitPrice: p.price, subtotal: p.price * it.quantity });
  }
  const subtotal = lines.reduce((s, l) => s + l.subtotal, 0);
  let discount = 0, coupon = null, couponError = null;
  if (code) {
    const c = await Coupon.findOne({ code: String(code).trim().toUpperCase(), isActive: true });
    const now = new Date();
    try {
      if (!c) throw new Error('Invalid coupon code');
      if (c.startsAt && c.startsAt > now) throw new Error('This coupon is not active yet');
      if (c.expiresAt && c.expiresAt < now) throw new Error('This coupon has expired');
      if (c.usageLimit && c.usedCount >= c.usageLimit) throw new Error('This coupon is fully redeemed');
      if (subtotal < c.minOrder) throw new Error(`Minimum order for this coupon is ₹${c.minOrder / 100}`);
      if (await CouponUsage.countDocuments({ coupon: c._id, user: userId }) >= c.perUserLimit) throw new Error('You have already used this coupon');
      if (c.firstOrderOnly && await Order.countDocuments({ customer: userId, orderStatus: { $ne: 'cancelled' } })) throw new Error('Valid on your first order only');
      const eligible = lines.filter(l => (!c.seller || String(l.product.seller) === String(c.seller)) && (!c.category || String(l.product.category) === String(c.category))).reduce((s, l) => s + l.subtotal, 0);
      if (!eligible) throw new Error('This coupon does not apply to items in your cart');
      discount = c.type === 'percent' ? Math.floor(eligible * c.value / 100) : Math.min(c.value, eligible);
      if (c.maxDiscount) discount = Math.min(discount, c.maxDiscount);
      coupon = c;
    } catch (e) { couponError = e.message; }
  }
  const threshold = await getSetting('freeShippingThreshold', 99900), fee = await getSetting('shippingFee', 4900);
  const shippingFee = lines.length && subtotal - discount < threshold ? fee : 0;
  return { lines, issues, subtotal, discount, shippingFee, tax: 0, total: subtotal - discount + shippingFee, coupon, couponError };
}

/* ---------- order lifecycle ---------- */
export async function restoreStock(order, reason) {
  for (const it of order.items) {
    const before = await Product.findByIdAndUpdate(it.product, { $inc: { stock: it.quantity } }, { new: false });
    if (before) await InventoryLog.create({ product: it.product, seller: it.seller, previous: before.stock, updated: before.stock + it.quantity, change: it.quantity, reason, order: order._id });
  }
}
export async function cancelOrder(order, reason = 'Cancelled') {
  if (order.orderStatus === 'cancelled') return order;
  await restoreStock(order, reason);
  await SellerOrder.updateMany({ order: order._id }, { status: 'cancelled' });
  order.orderStatus = 'cancelled'; order.statusHistory.push({ status: 'cancelled', note: reason }); await order.save();
  return order;
}
export async function finalizeOrder(order) {
  if (order.orderStatus !== 'pending') return order;
  order.orderStatus = 'confirmed'; order.statusHistory.push({ status: 'confirmed', note: order.paymentMethod === 'cod' ? 'Cash on delivery' : 'Payment received' }); await order.save();
  await SellerOrder.updateMany({ order: order._id, status: 'pending' }, { status: 'confirmed', $push: { statusHistory: { status: 'confirmed' } } });
  if (order.couponId) { await CouponUsage.create({ coupon: order.couponId, user: order.customer, order: order._id }); await Coupon.updateOne({ _id: order.couponId }, { $inc: { usedCount: 1 } }); }
  await Cart.updateOne({ user: order.customer }, { $pull: { items: { product: { $in: order.items.map(i => i.product) } } } });
  await notify(order.customer, 'Order confirmed', `Your order ${order.orderNumber} has been placed.`, `/account/orders/${order._id}`, 'order');
  for (const sid of new Set(order.items.map(i => String(i.seller)))) await notify(sid, 'New order', `You received a new order ${order.orderNumber}.`, '/seller/orders', 'order');
  const u = await User.findById(order.customer); if (u) sendMail(u.email, `Order ${order.orderNumber} confirmed`, `Thanks for shopping with ShopSphere! Total: ₹${order.totalAmount / 100}.`);
  return order;
}
const RANK = Object.fromEntries(ORDER_STATUS.map((s, i) => [s, i]));
export async function syncOrderStatus(orderId) {
  const sos = (await SellerOrder.find({ order: orderId })).filter(s => s.status !== 'cancelled');
  const order = await Order.findById(orderId); if (!order || !sos.length) return;
  const ranks = sos.map(s => RANK[s.status]); let next;
  if (ranks.every(r => r >= RANK.delivered)) next = 'delivered';
  else { const max = Math.max(...ranks); next = ORDER_STATUS[Math.min(max, RANK.out_for_delivery)]; }
  if (next !== order.orderStatus) {
    order.orderStatus = next; order.statusHistory.push({ status: next });
    if (next === 'delivered') {
      order.deliveredAt = new Date(); if (order.paymentMethod === 'cod') order.paymentStatus = 'paid';
      for (const it of order.items) await Product.updateOne({ _id: it.product }, { $inc: { soldCount: it.quantity } });
      await notify(order.customer, 'Order delivered', `Order ${order.orderNumber} was delivered. Tell us how it went — leave a review!`, `/account/reviews`, 'order');
    } else await notify(order.customer, 'Order update', `Order ${order.orderNumber} is now ${next.replace(/_/g, ' ')}.`, `/track-order/${order._id}`, 'order');
    await order.save();
  }
}

/* ---------- payments / refunds ---------- */
export async function createRefund(order, amount, reason, returnRequest) {
  const payment = await Payment.findOne({ order: order._id, status: 'paid' });
  if (!payment && order.paymentMethod === 'razorpay') return null;
  const refund = await Refund.create({ order: order._id, payment: payment?._id, returnRequest, user: order.customer, amount, reason, method: payment ? 'razorpay' : 'manual' });
  return refund;
}
export async function processRefund(refund) {
  if (['initiated', 'processed'].includes(refund.status)) return refund;
  const payment = refund.payment ? await Payment.findById(refund.payment) : null;
  if (payment?.gatewayPaymentId) {
    if (!rzp) { refund.failureReason = 'Razorpay is not configured on the server'; await refund.save(); return refund; }
    try {
      const r = await rzp.payments.refund(payment.gatewayPaymentId, { amount: refund.amount, speed: 'normal', notes: { refundId: String(refund._id) } });
      refund.gatewayRefundId = r.id; refund.method = 'razorpay'; refund.status = r.status === 'processed' ? 'processed' : 'initiated'; refund.failureReason = undefined;
    } catch (e) { refund.status = 'failed'; refund.failureReason = e?.error?.description || e.message; }
  } else { refund.method = 'manual'; refund.status = 'processed'; }
  await refund.save();
  if (['initiated', 'processed'].includes(refund.status)) await notify(refund.user, 'Refund update', `Your refund of ₹${refund.amount / 100} is ${refund.status}.`, '/account/returns', 'refund');
  return refund;
}
export async function markPaid(payment, rzpPayment) {
  const updated = await Payment.findOneAndUpdate({ _id: payment._id, status: { $ne: 'paid' } }, { status: 'paid', gatewayPaymentId: rzpPayment.id, method: rzpPayment.method, verifiedAt: new Date() }, { new: true });
  if (!updated) return false; // already processed (idempotent)
  const order = await Order.findById(payment.order); if (!order) return true;
  order.paymentStatus = 'paid'; await order.save();
  if (order.orderStatus === 'cancelled') { // paid after the order expired → give the money back
    const refund = await createRefund(order, order.totalAmount, 'Payment received after the order expired'); if (refund) await processRefund(refund);
  } else await finalizeOrder(order);
  return true;
}
export { rzpConfigured };
