import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { User, Session, SellerProfile, SellerOrder, SellerPayout, Product, Order, Payment, ReturnRequest, Refund, Coupon, Banner, Review, Shipment, SupportTicket, AuditLog, Category, Brand, CmsPage, Setting } from '../models/index.js';
import { ApiError, asyncHandler, ok, paginate, pageMeta, esc } from '../utils/index.js';
import { protect, authorize, validate } from '../middlewares/index.js';
import { notify, getSetting, clearSettingsCache } from '../services/index.js';
import { recalcRating } from './aftersales.js';
import { env } from '../config/env.js';

const r = Router(); r.use(protect, authorize('admin'));
const audit = (req, action, entity, id, meta) => AuditLog.create({ admin: req.user._id, action, entity, entityId: String(id || ''), meta }).catch(() => {});

const REG = {
  users: { M: User, search: ['name', 'email', 'phone'], actions: {
    block: async d => { if (d.role === 'admin') throw new ApiError(400, 'Admin accounts cannot be blocked'); d.accountStatus = 'blocked'; await Session.updateMany({ user: d._id }, { revoked: true }); },
    unblock: async d => { d.accountStatus = 'active'; } } },
  sellers: { M: SellerProfile, search: ['storeName', 'businessName'], pop: [{ path: 'user', select: 'name email phone' }], actions: {
    approve: async d => { d.status = 'approved'; d.approvedAt = new Date(); d.rejectionReason = undefined; await User.updateOne({ _id: d.user, role: 'customer' }, { role: 'seller' }); await notify(d.user, 'Seller application approved 🎉', 'You can now add products to your store.', '/seller', 'seller'); },
    reject: async (d, req) => { d.status = 'rejected'; d.rejectionReason = req.body?.reason || 'Application did not meet requirements'; await notify(d.user, 'Seller application update', d.rejectionReason, '/become-seller', 'seller'); } } },
  products: { M: Product, search: ['name', 'sku', 'sellerName'], pop: [{ path: 'category', select: 'name' }], actions: {
    approve: async d => { d.status = 'approved'; d.rejectionReason = undefined; await notify(d.seller, 'Product approved', `“${d.name}” is now live.`, '/seller/products', 'product'); },
    reject: async (d, req) => { d.status = 'rejected'; d.rejectionReason = req.body?.reason || 'Does not meet listing guidelines'; await notify(d.seller, 'Product rejected', `“${d.name}”: ${d.rejectionReason}`, '/seller/products', 'product'); },
    deactivate: async d => { d.status = 'inactive'; }, feature: async d => { d.isFeatured = !d.isFeatured; } } },
  orders: { M: Order, search: ['orderNumber'], pop: [{ path: 'customer', select: 'name email' }] },
  payments: { M: Payment, search: ['gatewayOrderId', 'gatewayPaymentId'], pop: [{ path: 'user', select: 'name' }, { path: 'order', select: 'orderNumber' }] },
  returns: { M: ReturnRequest, pop: [{ path: 'user', select: 'name' }, { path: 'product', select: 'name' }, { path: 'order', select: 'orderNumber' }] },
  refunds: { M: Refund, pop: [{ path: 'user', select: 'name' }, { path: 'order', select: 'orderNumber' }] },
  payouts: { M: SellerPayout, pop: [{ path: 'seller', select: 'name email' }], actions: { paid: async (d, req) => { d.status = 'paid'; d.paidAt = new Date(); d.reference = req.body?.reference || 'MANUAL'; await notify(d.seller, 'Payout sent', `₹${d.amount / 100} was paid to your account.`, '/seller/payouts', 'payout'); } } },
  coupons: { M: Coupon, search: ['code'] },
  banners: { M: Banner, search: ['title'] },
  reviews: { M: Review, pop: [{ path: 'product', select: 'name' }, { path: 'user', select: 'name' }], filter: q => q.reported === 'true' ? { isReported: true } : {}, actions: {
    hide: async d => { d.status = 'hidden'; }, show: async d => { d.status = 'visible'; }, keep: async d => { d.isReported = false; d.reportReason = undefined; } }, after: d => recalcRating(d.product) },
  shipments: { M: Shipment, search: ['orderNumber'], pop: [{ path: 'deliveryPartner', select: 'name' }, { path: 'seller', select: 'name' }] },
  support: { M: SupportTicket, search: ['subject'], pop: [{ path: 'user', select: 'name role' }] },
  'audit-logs': { M: AuditLog, pop: [{ path: 'admin', select: 'name' }] },
  categories: { M: Category, search: ['name'], pop: [{ path: 'parent', select: 'name' }] },
  brands: { M: Brand, search: ['name'] },
  cms: { M: CmsPage, search: ['title', 'slug'] },
};
const CREATE = { banners: ['title', 'image', 'link', 'position', 'isActive'], cms: ['slug', 'title', 'content', 'type', 'isPublished'] };

/* ---------- dashboard / reports / settings (declared before the generic /:resource routes) ---------- */
r.get('/dashboard', asyncHandler(async (req, res) => {
  const since = new Date(Date.now() - 6 * 864e5); since.setHours(0, 0, 0, 0); const live = { orderStatus: { $nin: ['cancelled', 'pending'] } };
  const [customers, sellers, products, orders, pendingOrders, completed, gmv, commission, pendingRefunds, pendingPayouts, pendingSellers, pendingProducts, week] = await Promise.all([
    User.countDocuments({ role: 'customer' }), SellerProfile.countDocuments({ status: 'approved' }), Product.countDocuments({ status: 'approved' }), Order.countDocuments(), Order.countDocuments({ orderStatus: { $in: ['pending', 'confirmed', 'processing'] } }), Order.countDocuments({ orderStatus: 'delivered' }),
    Order.aggregate([{ $match: live }, { $group: { _id: null, v: { $sum: '$totalAmount' } } }]), SellerOrder.aggregate([{ $match: { status: 'delivered' } }, { $group: { _id: null, v: { $sum: '$commission' } } }]),
    Refund.countDocuments({ status: { $in: ['pending', 'failed'] } }), SellerPayout.countDocuments({ status: 'pending' }), SellerProfile.countDocuments({ status: 'pending' }), Product.countDocuments({ status: 'pending' }),
    Order.aggregate([{ $match: { ...live, createdAt: { $gte: since } } }, { $group: { _id: { $dateToString: { format: '%a', date: '$createdAt' } }, v: { $sum: '$totalAmount' }, d: { $first: '$createdAt' } } }, { $sort: { d: 1 } }])]);
  ok(res, { stats: { gmv: gmv[0]?.v || 0, commission: commission[0]?.v || 0, orders, customers, sellers, products, pendingOrders, completed, pendingRefunds, pendingPayouts, pendingSellers, pendingProducts }, chart: week.map(w => [w._id, Math.round(w.v / 100)]) });
}));
r.get('/reports', asyncHandler(async (req, res) => {
  const days = Math.min(+req.query.days || 30, 365), since = new Date(Date.now() - days * 864e5); const live = { orderStatus: { $nin: ['cancelled', 'pending'] } };
  const [daily, byCat, topProducts, topSellers, total, cancelled, delivered, returns, payTotal, payFailed, gmv] = await Promise.all([
    Order.aggregate([{ $match: { ...live, createdAt: { $gte: since } } }, { $group: { _id: { $dateToString: { format: '%d %b', date: '$createdAt' } }, v: { $sum: '$totalAmount' }, d: { $first: '$createdAt' } } }, { $sort: { d: 1 } }]),
    Order.aggregate([{ $match: { ...live, createdAt: { $gte: since } } }, { $unwind: '$items' }, { $lookup: { from: 'products', localField: 'items.product', foreignField: '_id', as: 'p' } }, { $unwind: '$p' }, { $lookup: { from: 'categories', localField: 'p.category', foreignField: '_id', as: 'c' } }, { $unwind: '$c' }, { $group: { _id: '$c.name', v: { $sum: '$items.subtotal' } } }, { $sort: { v: -1 } }]),
    Product.find({ status: 'approved' }).sort('-soldCount').limit(10).select('name sellerName soldCount price').lean(),
    SellerOrder.aggregate([{ $match: { status: 'delivered' } }, { $group: { _id: '$seller', earnings: { $sum: '$sellerEarning' }, orders: { $sum: 1 } } }, { $sort: { earnings: -1 } }, { $limit: 10 }, { $lookup: { from: 'sellerprofiles', localField: '_id', foreignField: 'user', as: 's' } }, { $project: { storeName: { $first: '$s.storeName' }, earnings: 1, orders: 1 } }]),
    Order.countDocuments({ createdAt: { $gte: since } }), Order.countDocuments({ createdAt: { $gte: since }, orderStatus: 'cancelled' }), Order.countDocuments({ createdAt: { $gte: since }, orderStatus: 'delivered' }), ReturnRequest.countDocuments({ createdAt: { $gte: since } }),
    Payment.countDocuments({ createdAt: { $gte: since } }), Payment.countDocuments({ createdAt: { $gte: since }, status: 'failed' }), Order.aggregate([{ $match: { ...live, createdAt: { $gte: since } } }, { $group: { _id: null, v: { $sum: '$totalAmount' }, n: { $sum: 1 } } }])]);
  const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 : 0;
  ok(res, { days, chart: daily.map(d => [d._id, Math.round(d.v / 100)]), byCategory: byCat.map(c => ({ name: c._id, revenue: c.v })), topProducts, topSellers, rates: { cancellation: pct(cancelled, total), returns: pct(returns, delivered), paymentFailure: pct(payFailed, payTotal) }, averageOrderValue: gmv[0] ? Math.round(gmv[0].v / gmv[0].n) : 0, totals: { orders: total, gmv: gmv[0]?.v || 0 } });
}));
const SETTINGS = { commissionPercent: env.commission, freeShippingThreshold: 99900, shippingFee: 4900, deliveryFee: 4000, returnWindowDays: 7 };
r.get('/settings', asyncHandler(async (req, res) => { const out = {}; for (const k of Object.keys(SETTINGS)) out[k] = await getSetting(k, SETTINGS[k]); ok(res, out); }));
r.patch('/settings', validate(z.object({ commissionPercent: z.number().min(0).max(50), freeShippingThreshold: z.number().int().min(0), shippingFee: z.number().int().min(0), deliveryFee: z.number().int().min(0), returnWindowDays: z.number().int().min(0).max(60) }).partial().strict()), asyncHandler(async (req, res) => {
  for (const [k, v] of Object.entries(req.body)) await Setting.updateOne({ key: k }, { value: v }, { upsert: true }); clearSettingsCache(); await audit(req, 'update-settings', 'settings', '', req.body); ok(res, req.body, 'Settings saved');
}));
r.post('/delivery-partners', validate(z.object({ name: z.string().min(2), email: z.string().email().toLowerCase(), phone: z.string().regex(/^[6-9]\d{9}$/), password: z.string().min(8) })), asyncHandler(async (req, res) => {
  const u = await User.create({ ...req.body, password: await bcrypt.hash(req.body.password, 12), role: 'delivery', isEmailVerified: true }); await audit(req, 'create-delivery-partner', 'user', u._id); ok(res, u, 'Delivery partner created', 201);
}));
r.post('/payouts', validate(z.object({ sellerId: z.string().regex(/^[a-f\d]{24}$/i), amount: z.number().int().min(100), note: z.string().optional() })), asyncHandler(async (req, res) => {
  const me = req.body.sellerId; const [e] = await SellerOrder.aggregate([{ $match: { seller: new (await import('mongoose')).default.Types.ObjectId(me), status: 'delivered' } }, { $group: { _id: null, v: { $sum: '$sellerEarning' } } }]);
  const [p] = await SellerPayout.aggregate([{ $match: { seller: new (await import('mongoose')).default.Types.ObjectId(me) } }, { $group: { _id: null, v: { $sum: '$amount' } } }]);
  const available = (e?.v || 0) - (p?.v || 0); if (req.body.amount > available) throw new ApiError(400, `Seller's available balance is ₹${available / 100}`, 'INSUFFICIENT');
  const po = await SellerPayout.create({ seller: me, amount: req.body.amount, note: req.body.note }); await audit(req, 'create-payout', 'payout', po._id, { amount: po.amount }); ok(res, po, 'Payout created', 201);
}));

/* ---------- generic resources ---------- */
const resource = (req, res, next) => { req.reg = REG[req.params.resource]; req.reg ? next() : next(new ApiError(404, 'Unknown resource', 'NOT_FOUND')); };
r.get('/:resource', resource, asyncHandler(async (req, res) => {
  const { M, search, pop = [], filter } = req.reg; const { page, limit, skip } = paginate(req.query); const f = { ...(filter?.(req.query) || {}) };
  const sf = M.schema.path('status') ? 'status' : M.schema.path('orderStatus') ? 'orderStatus' : null;
  if (req.query.status && sf) f[sf] = req.query.status;
  if (req.query.role && M.schema.path('role')) f.role = req.query.role;
  if (req.query.search && search) { const rx = new RegExp(esc(String(req.query.search).slice(0, 60)), 'i'); f.$or = search.map(k => ({ [k]: rx })); }
  const [items, total] = await Promise.all([M.find(f).sort('-createdAt').skip(skip).limit(limit).populate(pop).lean(), M.countDocuments(f)]);
  ok(res, { items, pagination: pageMeta(page, limit, total) });
}));
r.post('/:resource/:id/:action', resource, asyncHandler(async (req, res) => {
  const fn = req.reg.actions?.[req.params.action]; if (!fn) throw new ApiError(404, 'Unknown action', 'NOT_FOUND');
  const d = await req.reg.M.findById(req.params.id); if (!d) throw new ApiError(404, 'Record not found', 'NOT_FOUND');
  await fn(d, req); await d.save(); if (req.reg.after) await req.reg.after(d);
  await audit(req, `${req.params.resource}:${req.params.action}`, req.params.resource, d._id, req.body); ok(res, d, 'Done');
}));
r.post('/:resource', resource, asyncHandler(async (req, res) => {
  const keys = CREATE[req.params.resource]; if (!keys) throw new ApiError(405, 'Create is not allowed here');
  const body = Object.fromEntries(keys.filter(k => req.body[k] !== undefined && req.body[k] !== '').map(k => [k, req.body[k]]));
  const d = await req.reg.M.create(body); await audit(req, `${req.params.resource}:create`, req.params.resource, d._id); ok(res, d, 'Created', 201);
}));
r.delete('/:resource/:id', resource, asyncHandler(async (req, res) => {
  if (!CREATE[req.params.resource]) throw new ApiError(405, 'Delete is not allowed here'); await req.reg.M.deleteOne({ _id: req.params.id }); await audit(req, `${req.params.resource}:delete`, req.params.resource, req.params.id); ok(res, null, 'Deleted');
}));
export default r;
