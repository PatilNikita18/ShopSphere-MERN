import { Router } from 'express';
import { z } from 'zod';
import { Order, SellerOrder, Product, InventoryLog, Address, Counter, SellerProfile, Cart, Shipment, User } from '../models/index.js';
import { ApiError, asyncHandler, ok, paginate, pageMeta } from '../utils/index.js';
import { protect, authorize, requireVerifiedEmail, validate } from '../middlewares/index.js';
import { env } from '../config/env.js';
import { calcCart, finalizeOrder, cancelOrder, createRefund, processRefund, getSetting } from '../services/index.js';

const r = Router();
const oid = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
r.use(protect);

const nextNumber = async () => { const y = new Date().getFullYear(); const c = await Counter.findOneAndUpdate({ _id: `order-${y}` }, { $inc: { seq: 1 } }, { new: true, upsert: true }); return `SS-${y}-${String(c.seq).padStart(6, '0')}`; };

r.post('/', authorize('customer'), requireVerifiedEmail, validate(z.object({ addressId: oid, paymentMethod: z.enum(['razorpay', 'cod']), couponCode: z.string().optional() })), asyncHandler(async (req, res) => {
  const { addressId, paymentMethod, couponCode } = req.body;
  const calc = await calcCart(req.user._id, couponCode); // prices, stock & coupon are all recomputed on the server
  if (!calc.lines.length) throw new ApiError(400, 'Your cart is empty', 'EMPTY_CART');
  if (calc.issues.length) throw new ApiError(409, calc.issues[0].message, 'CART_ISSUES', calc.issues);
  if (couponCode && calc.couponError) throw new ApiError(400, calc.couponError, 'BAD_COUPON');
  const a = await Address.findOne({ _id: addressId, user: req.user._id }); if (!a) throw new ApiError(404, 'Delivery address not found', 'NOT_FOUND');

  const reserved = []; let order = null;
  try {
    for (const l of calc.lines) { // atomic reservation → no overselling even with concurrent buyers
      const before = await Product.findOneAndUpdate({ _id: l.product._id, status: 'approved', stock: { $gte: l.quantity } }, { $inc: { stock: -l.quantity } }, { new: false });
      if (!before) throw new ApiError(409, `${l.product.name} just went out of stock`, 'OUT_OF_STOCK');
      reserved.push({ l, before });
    }
    const orderNumber = await nextNumber();
    order = await Order.create({
      orderNumber, customer: req.user._id, paymentMethod, couponCode: calc.coupon?.code, couponId: calc.coupon?._id,
      items: calc.lines.map(l => ({ product: l.product._id, seller: l.product.seller, name: l.product.name, icon: l.product.icon, image: l.product.images?.[0]?.url, quantity: l.quantity, unitPrice: l.unitPrice, subtotal: l.subtotal })),
      shippingAddress: { fullName: a.fullName, phone: a.phone, line1: a.line1, line2: a.line2, city: a.city, state: a.state, postalCode: a.postalCode, country: a.country },
      subtotal: calc.subtotal, discount: calc.discount, shippingFee: calc.shippingFee, tax: calc.tax, totalAmount: calc.total,
      paymentStatus: paymentMethod === 'cod' ? 'cod_pending' : 'pending', statusHistory: [{ status: 'pending', note: 'Order placed' }], expiresAt: paymentMethod === 'razorpay' ? new Date(Date.now() + 30 * 60e3) : undefined,
    });
    // split into seller-specific fulfilment orders + commission
    const groups = new Map(); for (const l of calc.lines) { const k = String(l.product.seller); (groups.get(k) || groups.set(k, []).get(k)).push(l); }
    const defRate = await getSetting('commissionPercent', env.commission); let left = calc.discount, i = 0;
    for (const [sid, ls] of groups) {
      i++; const sub = ls.reduce((s, l) => s + l.subtotal, 0);
      const share = i === groups.size ? left : Math.floor(calc.discount * sub / calc.subtotal); left -= share;
      const prof = await SellerProfile.findOne({ user: sid }); const rate = prof?.commissionRate ?? defRate;
      const commission = Math.round((sub - share) * rate / 100);
      await SellerOrder.create({ order: order._id, orderNumber, seller: sid, items: ls.map(l => ({ product: l.product._id, name: l.product.name, icon: l.product.icon, quantity: l.quantity, unitPrice: l.unitPrice, subtotal: l.subtotal })),
        subtotal: sub, discountShare: share, commissionRate: rate, commission, sellerEarning: sub - share - commission, statusHistory: [{ status: 'pending' }] });
    }
    await InventoryLog.insertMany(reserved.map(({ l, before }) => ({ product: l.product._id, seller: l.product.seller, previous: before.stock, updated: before.stock - l.quantity, change: -l.quantity, reason: 'Order placed', order: order._id, by: req.user._id })));
    if (paymentMethod === 'cod') await finalizeOrder(order);
  } catch (e) { // roll everything back
    for (const { l } of reserved) await Product.updateOne({ _id: l.product._id }, { $inc: { stock: l.quantity } });
    if (order) { await SellerOrder.deleteMany({ order: order._id }); await Order.deleteOne({ _id: order._id }); await InventoryLog.deleteMany({ order: order._id }); }
    throw e;
  }
  ok(res, { order, needsPayment: paymentMethod === 'razorpay' }, 'Order placed', 201);
}));

r.get('/', asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req.query); const f = { customer: req.user._id, ...(req.query.status && { orderStatus: req.query.status }) };
  const [items, total] = await Promise.all([Order.find(f).sort('-createdAt').skip(skip).limit(limit), Order.countDocuments(f)]);
  ok(res, { orders: items, pagination: pageMeta(page, limit, total) });
}));
const mine = async (req) => { const o = await Order.findById(req.params.id); if (!o || (String(o.customer) !== String(req.user._id) && req.user.role !== 'admin')) throw new ApiError(404, 'Order not found', 'NOT_FOUND'); return o; };
r.get('/:id', asyncHandler(async (req, res) => ok(res, await mine(req))));
r.get('/:id/tracking', asyncHandler(async (req, res) => {
  const o = await mine(req); const shipments = await Shipment.find({ order: o._id }).select('status tracking orderNumber deliveryPartner').populate('deliveryPartner', 'name phone');
  ok(res, { orderNumber: o.orderNumber, status: o.orderStatus, paymentStatus: o.paymentStatus, history: o.statusHistory, shipments });
}));
r.post('/:id/cancel', authorize('customer'), asyncHandler(async (req, res) => {
  const o = await mine(req); const sos = await SellerOrder.find({ order: o._id });
  if (!['pending', 'confirmed', 'processing'].includes(o.orderStatus) || sos.some(s => ['packed', 'shipped', 'out_for_delivery', 'delivered'].includes(s.status))) throw new ApiError(400, 'This order can no longer be cancelled. Request a return after delivery.', 'NOT_CANCELLABLE');
  await cancelOrder(o, req.body?.reason || 'Cancelled by customer');
  if (o.paymentStatus === 'paid' && o.paymentMethod === 'razorpay') { const rf = await createRefund(o, o.totalAmount, 'Order cancelled'); if (rf) await processRefund(rf); }
  ok(res, o, 'Order cancelled');
}));
r.post('/:id/reorder', authorize('customer'), asyncHandler(async (req, res) => {
  const o = await mine(req); const cart = (await Cart.findOne({ user: req.user._id })) || new Cart({ user: req.user._id, items: [] }); let added = 0;
  for (const it of o.items) { const p = await Product.findOne({ _id: it.product, status: 'approved', stock: { $gt: 0 } }); if (!p) continue; const ex = cart.items.find(i => String(i.product) === String(p._id)); if (ex) ex.quantity = Math.min(ex.quantity + it.quantity, p.stock, 20); else cart.items.push({ product: p._id, quantity: Math.min(it.quantity, p.stock) }); added++; }
  await cart.save(); ok(res, { added }, added ? 'Items added to cart' : 'None of these items are available right now');
}));
r.get('/:id/invoice', asyncHandler(async (req, res) => { const o = await mine(req); const u = await User.findById(o.customer); ok(res, { invoiceNumber: `INV-${o.orderNumber}`, date: o.createdAt, billTo: { name: u?.name, email: u?.email, address: o.shippingAddress }, items: o.items, subtotal: o.subtotal, discount: o.discount, shippingFee: o.shippingFee, tax: o.tax, total: o.totalAmount, paymentMethod: o.paymentMethod, paymentStatus: o.paymentStatus }); }));
export default r;
