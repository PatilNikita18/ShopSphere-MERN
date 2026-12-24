import { Router } from 'express';
import { z } from 'zod';
import { SellerProfile, SellerOrder, Order, Product, Shipment, SellerPayout, ReturnRequest, Review, InventoryLog } from '../models/index.js';
import { ApiError, asyncHandler, ok, paginate, pageMeta, shapeProduct, esc } from '../utils/index.js';
import { protect, authorize, requireApprovedSeller, validate } from '../middlewares/index.js';
import { syncOrderStatus, notify } from '../services/index.js';

const r = Router(); r.use(protect);
const url = z.string().url().startsWith('https://');
const profileFields = { businessName: z.string().trim().min(2).max(120), storeName: z.string().trim().min(2).max(80), description: z.string().max(1000).optional(), email: z.string().email().optional(), phone: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number').optional(),
  businessType: z.string().max(60).optional(), gstNumber: z.string().max(20).optional(), panNumber: z.string().max(12).optional(), address: z.object({ line1: z.string(), city: z.string(), state: z.string(), postalCode: z.string() }).optional(),
  bank: z.object({ accountHolder: z.string(), accountLast4: z.string().length(4, 'Send only the last 4 digits'), ifsc: z.string() }).optional(), documents: z.array(z.object({ name: z.string(), url })).max(6).optional() };

r.post('/register', authorize('customer'), validate(z.object(profileFields)), asyncHandler(async (req, res) => {
  if (await SellerProfile.exists({ user: req.user._id })) throw new ApiError(409, 'You have already applied to sell on ShopSphere', 'DUPLICATE');
  const p = await SellerProfile.create({ ...req.body, user: req.user._id }); ok(res, p, 'Application submitted. We will review it shortly.', 201);
}));
r.get('/application', asyncHandler(async (req, res) => ok(res, await SellerProfile.findOne({ user: req.user._id }))));

const seller = [authorize('seller'), requireApprovedSeller];
r.get('/me', ...seller, (req, res) => ok(res, req.seller));
r.patch('/me', ...seller, validate(z.object(profileFields).partial().strict()), asyncHandler(async (req, res) => { Object.assign(req.seller, req.body); await req.seller.save(); ok(res, req.seller, 'Profile updated'); }));
r.get('/store', ...seller, (req, res) => ok(res, req.seller));
r.patch('/store', ...seller, validate(z.object({ storeName: profileFields.storeName.optional(), description: profileFields.description, logo: url.optional(), banner: url.optional(), phone: profileFields.phone, email: profileFields.email }).strict()), asyncHandler(async (req, res) => {
  Object.assign(req.seller, req.body); await req.seller.save(); if (req.body.storeName) await Product.updateMany({ seller: req.user._id }, { sellerName: req.body.storeName }); ok(res, req.seller, 'Store updated');
}));
r.post('/documents', ...seller, validate(z.object({ name: z.string(), url })), asyncHandler(async (req, res) => { req.seller.documents.push(req.body); await req.seller.save(); ok(res, req.seller.documents, 'Document added'); }));

const net = { $subtract: ['$subtotal', '$discountShare'] };
r.get('/dashboard', ...seller, asyncHandler(async (req, res) => {
  const me = req.user._id, since = new Date(Date.now() - 6 * 864e5); since.setHours(0, 0, 0, 0);
  const [rev, orders, products, pending, low, week] = await Promise.all([
    SellerOrder.aggregate([{ $match: { seller: me, status: { $nin: ['cancelled', 'pending'] } } }, { $group: { _id: null, v: { $sum: net } } }]),
    SellerOrder.countDocuments({ seller: me, status: { $ne: 'cancelled' } }), Product.countDocuments({ seller: me, status: { $ne: 'archived' } }),
    SellerOrder.countDocuments({ seller: me, status: { $in: ['confirmed', 'processing'] } }), Product.countDocuments({ seller: me, status: 'approved', $expr: { $lte: ['$stock', '$lowStockThreshold'] } }),
    SellerOrder.aggregate([{ $match: { seller: me, createdAt: { $gte: since }, status: { $nin: ['cancelled', 'pending'] } } }, { $group: { _id: { $dateToString: { format: '%a', date: '$createdAt' } }, v: { $sum: net }, d: { $first: '$createdAt' } } }, { $sort: { d: 1 } }])]);
  ok(res, { stats: { revenue: rev[0]?.v || 0, orders, products, pending, lowStock: low }, chart: week.map(w => [w._id, Math.round(w.v / 100)]) });
}));
r.get('/products', ...seller, asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req.query); const f = { seller: req.user._id, status: req.query.status || { $ne: 'archived' }, ...(req.query.search && { name: new RegExp(esc(req.query.search), 'i') }) };
  const [items, total] = await Promise.all([Product.find(f).populate('category', 'name slug').sort('-createdAt').skip(skip).limit(limit), Product.countDocuments(f)]);
  ok(res, { items: items.map(shapeProduct), pagination: pageMeta(page, limit, total) });
}));
r.get('/products/:id', ...seller, asyncHandler(async (req, res) => { const p = await Product.findOne({ _id: req.params.id, seller: req.user._id }); if (!p) throw new ApiError(404, 'Product not found', 'NOT_FOUND'); ok(res, p); }));
const inv = (extra = {}) => asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req.query); const f = { seller: req.user._id, status: { $in: ['approved', 'pending', 'inactive'] }, ...extra };
  const [items, total] = await Promise.all([Product.find(f).sort('stock').skip(skip).limit(limit), Product.countDocuments(f)]); ok(res, { items: items.map(shapeProduct), pagination: pageMeta(page, limit, total) });
});
r.get('/inventory', ...seller, inv()); r.get('/inventory/low-stock', ...seller, inv({ $expr: { $lte: ['$stock', '$lowStockThreshold'] } }));
r.get('/inventory/logs', ...seller, asyncHandler(async (req, res) => { const { page, limit, skip } = paginate(req.query); const f = { seller: req.user._id }; const [items, total] = await Promise.all([InventoryLog.find(f).sort('-createdAt').skip(skip).limit(limit).populate('product', 'name'), InventoryLog.countDocuments(f)]); ok(res, { items, pagination: pageMeta(page, limit, total) }); }));

r.get('/orders', ...seller, asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req.query); const f = { seller: req.user._id, status: req.query.status || { $ne: 'pending' } };
  const [items, total] = await Promise.all([SellerOrder.find(f).sort('-createdAt').skip(skip).limit(limit).populate({ path: 'order', select: 'shippingAddress paymentMethod paymentStatus customer', populate: { path: 'customer', select: 'name' } }), SellerOrder.countDocuments(f)]);
  ok(res, { items, pagination: pageMeta(page, limit, total) });
}));
const STEP = { confirmed: 'processing', processing: 'packed' };
r.patch('/orders/:id/status', ...seller, validate(z.object({ status: z.enum(['processing', 'packed']) })), asyncHandler(async (req, res) => {
  const so = await SellerOrder.findOne({ _id: req.params.id, seller: req.user._id }); if (!so) throw new ApiError(404, 'Order not found', 'NOT_FOUND');
  if (STEP[so.status] !== req.body.status) throw new ApiError(409, `This order is ${so.status}; it cannot move to ${req.body.status}`, 'BAD_STATE');
  so.status = req.body.status; so.statusHistory.push({ status: so.status }); await so.save();
  if (so.status === 'packed') { // ready for pickup → admin assigns a delivery partner
    const o = await Order.findById(so.order); const base = o.subtotal - o.discount;
    await Shipment.create({ order: o._id, sellerOrder: so._id, orderNumber: o.orderNumber, seller: so.seller, address: o.shippingAddress, cod: o.paymentMethod === 'cod', codAmount: o.paymentMethod === 'cod' && base ? Math.round(o.totalAmount * (so.subtotal - so.discountShare) / base) : 0, tracking: [{ status: 'pending', note: 'Packed and ready for pickup' }] });
  }
  await syncOrderStatus(so.order); ok(res, so, 'Order updated');
}));
r.get('/earnings', ...seller, asyncHandler(async (req, res) => {
  const me = req.user._id; const sum = async match => (await SellerOrder.aggregate([{ $match: { seller: me, ...match } }, { $group: { _id: null, gross: { $sum: net }, commission: { $sum: '$commission' }, earning: { $sum: '$sellerEarning' } } }]))[0] || { gross: 0, commission: 0, earning: 0 };
  const [done, open, paid, requested] = await Promise.all([sum({ status: 'delivered' }), sum({ status: { $in: ['confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery'] } }), SellerPayout.aggregate([{ $match: { seller: me, status: 'paid' } }, { $group: { _id: null, v: { $sum: '$amount' } } }]), SellerPayout.aggregate([{ $match: { seller: me, status: 'pending' } }, { $group: { _id: null, v: { $sum: '$amount' } } }])]);
  const paidOut = paid[0]?.v || 0, inProgress = requested[0]?.v || 0;
  ok(res, { gross: done.gross, commission: done.commission, net: done.earning, pending: open.earning, paidOut, available: Math.max(0, done.earning - paidOut - inProgress) });
}));
r.get('/analytics', ...seller, asyncHandler(async (req, res) => {
  const me = req.user._id, since = new Date(Date.now() - 29 * 864e5);
  const [daily, top] = await Promise.all([SellerOrder.aggregate([{ $match: { seller: me, createdAt: { $gte: since }, status: { $nin: ['cancelled', 'pending'] } } }, { $group: { _id: { $dateToString: { format: '%d %b', date: '$createdAt' } }, v: { $sum: net }, n: { $sum: 1 }, d: { $first: '$createdAt' } } }, { $sort: { d: 1 } }]),
    SellerOrder.aggregate([{ $match: { seller: me, status: { $nin: ['cancelled', 'pending'] } } }, { $unwind: '$items' }, { $group: { _id: '$items.name', units: { $sum: '$items.quantity' }, revenue: { $sum: '$items.subtotal' } } }, { $sort: { units: -1 } }, { $limit: 8 }])]);
  ok(res, { chart: daily.map(d => [d._id, Math.round(d.v / 100)]), orders: daily.reduce((s, d) => s + d.n, 0), revenue: daily.reduce((s, d) => s + d.v, 0), top: top.map(t => ({ name: t._id, units: t.units, revenue: t.revenue })) });
}));
r.get('/payouts', ...seller, asyncHandler(async (req, res) => ok(res, await SellerPayout.find({ seller: req.user._id }).sort('-createdAt').limit(100))));
r.get('/returns', ...seller, asyncHandler(async (req, res) => ok(res, await ReturnRequest.find({ seller: req.user._id }).sort('-createdAt').populate('product', 'name').populate('order', 'orderNumber').limit(200))));
r.get('/reviews', ...seller, asyncHandler(async (req, res) => { const ids = (await Product.find({ seller: req.user._id }).select('_id')).map(p => p._id); ok(res, await Review.find({ product: { $in: ids } }).sort('-createdAt').populate('product', 'name').populate('user', 'name').limit(200)); }));
export default r;
