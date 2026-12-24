import { Router } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { env } from '../config/env.js';
import { rzp } from '../config/razorpay.js';
import { Order, Payment, PaymentEvent, Refund } from '../models/index.js';
import { ApiError, asyncHandler, ok, safeEqual, sha256 } from '../utils/index.js';
import { protect, authorize, validate } from '../middlewares/index.js';
import { markPaid, createRefund, processRefund, notify } from '../services/index.js';

const r = Router();
const hmac = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');
r.use((req, res, next) => req.path === '/webhook' ? next() : protect(req, res, next));

/* STEP 1 – the server creates a Razorpay order (amount comes from OUR database, never from the browser) */
r.post('/create-order', authorize('customer'), validate(z.object({ orderId: z.string().regex(/^[a-f\d]{24}$/i) })), asyncHandler(async (req, res) => {
  if (!rzp) throw new ApiError(503, 'Online payments are not set up yet. Please choose Cash on Delivery.', 'RAZORPAY_NOT_CONFIGURED');
  const order = await Order.findOne({ _id: req.body.orderId, customer: req.user._id });
  if (!order) throw new ApiError(404, 'Order not found', 'NOT_FOUND');
  if (order.paymentMethod !== 'razorpay' || order.paymentStatus === 'paid' || order.orderStatus !== 'pending') throw new ApiError(400, 'This order is not waiting for payment', 'NOT_PAYABLE');
  let pay = await Payment.findOne({ order: order._id, status: { $in: ['created', 'failed'] } });
  if (!pay) {
    const ro = await rzp.orders.create({ amount: order.totalAmount, currency: 'INR', receipt: order.orderNumber, notes: { orderId: String(order._id) } });
    pay = await Payment.create({ user: req.user._id, order: order._id, gatewayOrderId: ro.id, amount: order.totalAmount });
  }
  order.expiresAt = new Date(Date.now() + 30 * 60e3); await order.save();
  ok(res, { keyId: env.rzpKeyId, razorpayOrderId: pay.gatewayOrderId, amount: pay.amount, currency: 'INR', orderId: order._id, orderNumber: order.orderNumber, prefill: { name: req.user.name, email: req.user.email, contact: req.user.phone } });
}));

/* STEP 2 – verify the signature + re-check with Razorpay before marking anything as paid */
r.post('/verify', authorize('customer'), validate(z.object({ razorpay_order_id: z.string(), razorpay_payment_id: z.string(), razorpay_signature: z.string() })), asyncHandler(async (req, res) => {
  if (!rzp) throw new ApiError(503, 'Payments are not configured', 'RAZORPAY_NOT_CONFIGURED');
  const { razorpay_order_id: oid, razorpay_payment_id: pid, razorpay_signature: sig } = req.body;
  const pay = await Payment.findOne({ gatewayOrderId: oid, user: req.user._id }); if (!pay) throw new ApiError(404, 'Payment not found', 'NOT_FOUND');
  if (pay.status === 'paid') return ok(res, { orderId: pay.order }, 'Payment already verified');
  if (!safeEqual(hmac(env.rzpSecret, `${oid}|${pid}`), sig)) throw new ApiError(400, 'Payment signature mismatch', 'BAD_SIGNATURE');
  let rp = await rzp.payments.fetch(pid);
  if (rp.order_id !== oid || rp.amount !== pay.amount || rp.currency !== 'INR') throw new ApiError(400, 'Payment details do not match this order', 'MISMATCH');
  if (rp.status === 'authorized') rp = await rzp.payments.capture(pid, pay.amount, 'INR');
  if (rp.status !== 'captured') throw new ApiError(402, 'Payment has not been completed', 'NOT_CAPTURED');
  await markPaid(pay, rp); ok(res, { orderId: pay.order }, 'Payment verified');
}));

r.get('/history', asyncHandler(async (req, res) => ok(res, await Payment.find({ user: req.user._id }).sort('-createdAt').populate('order', 'orderNumber').limit(100))));
r.get('/:orderId', asyncHandler(async (req, res) => {
  const o = await Order.findById(req.params.orderId); if (!o || (String(o.customer) !== String(req.user._id) && req.user.role !== 'admin')) throw new ApiError(404, 'Order not found', 'NOT_FOUND');
  ok(res, await Payment.find({ order: o._id }).sort('-createdAt'));
}));
r.post('/:id/refund', authorize('admin'), validate(z.object({ amount: z.number().int().min(100).optional(), reason: z.string().max(200).optional() })), asyncHandler(async (req, res) => {
  const pay = await Payment.findById(req.params.id); if (!pay || pay.status !== 'paid') throw new ApiError(400, 'Only paid payments can be refunded', 'NOT_REFUNDABLE');
  const order = await Order.findById(pay.order); const amount = req.body.amount || pay.amount; if (amount > pay.amount) throw new ApiError(400, 'Refund exceeds payment amount');
  const rf = await createRefund(order, amount, req.body.reason || 'Refund by admin'); ok(res, await processRefund(rf), 'Refund initiated');
}));
export default r;

/* STEP 3 – webhook (mounted in app.js BEFORE express.json so the raw body is available for signature checks) */
export const webhook = async (req, res) => {
  const sig = req.headers['x-razorpay-signature']; const raw = req.body;
  if (!env.rzpWebhook || !sig || !Buffer.isBuffer(raw)) return res.status(400).json({ ok: false });
  if (!safeEqual(hmac(env.rzpWebhook, raw), sig)) return res.status(400).json({ ok: false, message: 'Bad signature' });
  let evt; try { evt = JSON.parse(raw.toString('utf8')); } catch { return res.status(400).json({ ok: false }); }
  const eventId = req.headers['x-razorpay-event-id'] || sha256(raw);
  try { await PaymentEvent.create({ eventId, type: evt.event, payload: evt }); }
  catch (e) { if (e.code === 11000) return res.json({ received: true, duplicate: true }); console.error(e); return res.status(500).json({ ok: false }); } // duplicates are ignored (idempotent)
  try {
    const pe = evt.payload?.payment?.entity;
    if (['payment.captured', 'order.paid'].includes(evt.event) && pe) {
      const pay = await Payment.findOne({ gatewayOrderId: pe.order_id });
      if (pay && pe.amount === pay.amount) await markPaid(pay, pe); else if (pay) console.error('⚠️ webhook amount mismatch', pe.id);
    } else if (evt.event === 'payment.failed' && pe) {
      const pay = await Payment.findOne({ gatewayOrderId: pe.order_id });
      if (pay && pay.status !== 'paid') { pay.status = 'failed'; pay.failureReason = pe.error_description; await pay.save(); await notify(pay.user, 'Payment failed', 'Your payment did not go through. You can retry from My orders.', '/account/orders', 'payment'); }
    } else if (['refund.processed', 'refund.failed'].includes(evt.event)) {
      const re = evt.payload?.refund?.entity; const rf = re && await Refund.findOne({ gatewayRefundId: re.id });
      if (rf) { rf.status = evt.event === 'refund.processed' ? 'processed' : 'failed'; await rf.save(); if (rf.status === 'processed') await notify(rf.user, 'Refund completed', `Your refund of ₹${rf.amount / 100} has been processed.`, '/account/returns', 'refund'); }
    }
  } catch (e) { await PaymentEvent.deleteOne({ eventId }); console.error('webhook handling failed', e); return res.status(500).json({ ok: false }); } // Razorpay will retry
  res.json({ received: true });
};
