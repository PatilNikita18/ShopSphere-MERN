import { Router } from 'express';
import { z } from 'zod';
import { Order, Product, ReturnRequest, Refund, Review } from '../models/index.js';
import { ApiError, asyncHandler, ok, paginate, pageMeta } from '../utils/index.js';
import { protect, authorize, validate } from '../middlewares/index.js';
import { createRefund, processRefund, notify, getSetting } from '../services/index.js';
const oid = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

/* ---------- returns ---------- */
export const returnsRouter = Router(); returnsRouter.use(protect);
const populate = [{ path: 'product', select: 'name icon slug' }, { path: 'user', select: 'name email' }, { path: 'order', select: 'orderNumber' }];
returnsRouter.post('/', authorize('customer'), validate(z.object({ orderId: oid, productId: oid, quantity: z.number().int().min(1).default(1), reason: z.string().min(3).max(200), description: z.string().max(1000).optional(), images: z.array(z.string().url()).max(4).optional() })), asyncHandler(async (req, res) => {
  const { orderId, productId, quantity, reason, description, images } = req.body;
  const o = await Order.findOne({ _id: orderId, customer: req.user._id }); if (!o) throw new ApiError(404, 'Order not found', 'NOT_FOUND');
  const windowDays = await getSetting('returnWindowDays', 7);
  if (o.orderStatus !== 'delivered' || Date.now() - new Date(o.deliveredAt).getTime() > windowDays * 864e5) throw new ApiError(400, `Returns are allowed within ${windowDays} days of delivery`, 'NOT_RETURNABLE');
  const it = o.items.find(i => String(i.product) === productId); if (!it || quantity > it.quantity) throw new ApiError(400, 'Invalid item or quantity', 'BAD_ITEM');
  if (await ReturnRequest.exists({ order: o._id, product: productId, status: { $ne: 'rejected' } })) throw new ApiError(409, 'A return request already exists for this item', 'DUPLICATE');
  const net = o.subtotal ? (it.subtotal * quantity / it.quantity) * (1 - o.discount / o.subtotal) : 0;
  const rr = await ReturnRequest.create({ order: o._id, product: productId, user: req.user._id, seller: it.seller, quantity, reason, description, images, refundAmount: Math.round(net) });
  await notify(it.seller, 'Return requested', `A customer requested a return on order ${o.orderNumber}.`, '/seller/returns', 'return'); ok(res, rr, 'Return request submitted', 201);
}));
returnsRouter.get('/', asyncHandler(async (req, res) => {
  const f = req.user.role === 'customer' ? { user: req.user._id } : req.user.role === 'seller' ? { seller: req.user._id } : req.user.role === 'admin' ? {} : null; if (!f) throw new ApiError(403, 'Not allowed');
  ok(res, await ReturnRequest.find(f).sort('-createdAt').populate(populate).limit(200));
}));
const owned = async req => { const rr = await ReturnRequest.findById(req.params.id); if (!rr || (req.user.role === 'seller' && String(rr.seller) !== String(req.user._id)) || (req.user.role === 'customer' && String(rr.user) !== String(req.user._id))) throw new ApiError(404, 'Return request not found', 'NOT_FOUND'); return rr; };
returnsRouter.get('/:id', asyncHandler(async (req, res) => ok(res, await (await owned(req)).populate(populate))));
const decide = (status) => asyncHandler(async (req, res) => {
  if (!['seller', 'admin'].includes(req.user.role)) throw new ApiError(403, 'Not allowed');
  const rr = await owned(req); if (rr.status !== 'requested') throw new ApiError(409, `Already ${rr.status}`, 'BAD_STATE'); // explicit state transition
  rr.status = status; rr.decisionNote = req.body?.note; await rr.save(); await notify(rr.user, `Return ${status}`, `Your return request was ${status}.`, '/account/returns', 'return'); ok(res, rr, `Return ${status}`);
});
returnsRouter.patch('/:id/approve', decide('approved')); returnsRouter.patch('/:id/reject', decide('rejected'));
returnsRouter.patch('/:id/status', validate(z.object({ status: z.literal('received') })), asyncHandler(async (req, res) => {
  if (!['seller', 'admin'].includes(req.user.role)) throw new ApiError(403, 'Not allowed');
  const rr = await owned(req); if (rr.status !== 'approved') throw new ApiError(409, 'Return must be approved first', 'BAD_STATE');
  rr.status = 'received'; await rr.save(); await Product.updateOne({ _id: rr.product }, { $inc: { stock: rr.quantity } });
  const o = await Order.findById(rr.order); const rf = await createRefund(o, rr.refundAmount, `Return: ${rr.reason}`, rr._id); // admin then processes the refund
  ok(res, { returnRequest: rr, refund: rf }, 'Return received. Refund created for admin processing.');
}));

/* ---------- refunds ---------- */
export const refundsRouter = Router(); refundsRouter.use(protect);
refundsRouter.get('/', asyncHandler(async (req, res) => ok(res, await Refund.find(req.user.role === 'admin' ? {} : { user: req.user._id }).sort('-createdAt').populate('order', 'orderNumber').populate('user', 'name').limit(200))));
refundsRouter.get('/:id', asyncHandler(async (req, res) => { const f = await Refund.findById(req.params.id).populate('order', 'orderNumber'); if (!f || (req.user.role !== 'admin' && String(f.user) !== String(req.user._id))) throw new ApiError(404, 'Refund not found'); ok(res, f); }));
refundsRouter.post('/:id/process', authorize('admin'), asyncHandler(async (req, res) => {
  const f = await Refund.findById(req.params.id); if (!f) throw new ApiError(404, 'Refund not found'); await processRefund(f);
  if (f.returnRequest && ['initiated', 'processed'].includes(f.status)) await ReturnRequest.updateOne({ _id: f.returnRequest }, { status: 'refunded' });
  ok(res, f, f.status === 'failed' ? `Refund failed: ${f.failureReason}` : 'Refund processed');
}));

/* ---------- reviews ---------- */
export async function recalcRating(productId) {
  const [a] = await Review.aggregate([{ $match: { product: new (await import('mongoose')).default.Types.ObjectId(String(productId)), status: 'visible' } }, { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } }]);
  await Product.updateOne({ _id: productId }, { ratingAverage: a ? Math.round(a.avg * 10) / 10 : 0, ratingCount: a?.n || 0 });
}
export const reviewsRouter = Router();
reviewsRouter.get('/product/:productId', asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req.query); const f = { product: req.params.productId, status: 'visible' };
  const [items, total] = await Promise.all([Review.find(f).sort('-createdAt').skip(skip).limit(limit).populate('user', 'name'), Review.countDocuments(f)]);
  ok(res, { reviews: items, pagination: pageMeta(page, limit, total) });
}));
reviewsRouter.use(protect);
reviewsRouter.get('/mine', authorize('customer'), asyncHandler(async (req, res) => {
  const reviews = await Review.find({ user: req.user._id }).sort('-createdAt').populate('product', 'name icon slug');
  const done = new Set(reviews.map(r => String(r.product._id))); const orders = await Order.find({ customer: req.user._id, orderStatus: 'delivered' }); const pending = [];
  for (const o of orders) for (const i of o.items) if (!done.has(String(i.product)) && !pending.some(p => p.productId === String(i.product))) pending.push({ productId: String(i.product), name: i.name, icon: i.icon, orderId: o._id });
  ok(res, { reviews, pending });
}));
reviewsRouter.post('/', authorize('customer'), validate(z.object({ productId: oid, rating: z.number().int().min(1).max(5), comment: z.string().max(1500).optional() })), asyncHandler(async (req, res) => {
  const o = await Order.findOne({ customer: req.user._id, orderStatus: 'delivered', 'items.product': req.body.productId });
  if (!o) throw new ApiError(403, 'Only customers who received this product can review it', 'NOT_VERIFIED_BUYER');
  const rv = await Review.create({ product: req.body.productId, user: req.user._id, order: o._id, rating: req.body.rating, comment: req.body.comment, verifiedPurchase: true });
  await recalcRating(req.body.productId); ok(res, rv, 'Review submitted', 201);
}));
reviewsRouter.patch('/:id', authorize('customer'), validate(z.object({ rating: z.number().int().min(1).max(5).optional(), comment: z.string().max(1500).optional() })), asyncHandler(async (req, res) => {
  const rv = await Review.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, req.body, { new: true }); if (!rv) throw new ApiError(404, 'Review not found'); await recalcRating(rv.product); ok(res, rv, 'Review updated');
}));
reviewsRouter.delete('/:id', asyncHandler(async (req, res) => {
  const rv = await Review.findOneAndDelete(req.user.role === 'admin' ? { _id: req.params.id } : { _id: req.params.id, user: req.user._id }); if (!rv) throw new ApiError(404, 'Review not found'); await recalcRating(rv.product); ok(res, null, 'Review deleted');
}));
reviewsRouter.post('/:id/report', validate(z.object({ reason: z.string().min(3).max(200) })), asyncHandler(async (req, res) => { await Review.updateOne({ _id: req.params.id }, { isReported: true, reportReason: req.body.reason }); ok(res, null, 'Review reported'); }));
reviewsRouter.post('/:id/reply', authorize('seller'), validate(z.object({ reply: z.string().min(1).max(800) })), asyncHandler(async (req, res) => {
  const rv = await Review.findById(req.params.id); const p = rv && await Product.findOne({ _id: rv.product, seller: req.user._id }); if (!p) throw new ApiError(404, 'Review not found');
  rv.sellerReply = req.body.reply; await rv.save(); ok(res, rv, 'Reply posted');
}));
