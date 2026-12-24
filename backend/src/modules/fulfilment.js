import { Router } from 'express';
import { z } from 'zod';
import { Shipment, SellerOrder, User } from '../models/index.js';
import { ApiError, asyncHandler, ok } from '../utils/index.js';
import { protect, authorize, validate } from '../middlewares/index.js';
import { syncOrderStatus, notify, getSetting } from '../services/index.js';

const NEXT = { pending: ['assigned'], assigned: ['picked_up'], picked_up: ['in_transit', 'out_for_delivery'], in_transit: ['out_for_delivery'], out_for_delivery: ['delivered', 'failed'], failed: ['out_for_delivery', 'returned'] };
const SO_STATUS = { picked_up: 'shipped', in_transit: 'shipped', out_for_delivery: 'out_for_delivery', delivered: 'delivered' };
const POP = [{ path: 'deliveryPartner', select: 'name phone' }];

export async function advanceShipment(sh, status, note) {
  if (!(NEXT[sh.status] || []).includes(status)) throw new ApiError(409, `Cannot move a shipment from ${sh.status} to ${status}`, 'BAD_STATE');
  sh.status = status; sh.tracking.push({ status, note }); if (status === 'failed') sh.failedReason = note; if (status === 'delivered') sh.deliveredAt = new Date(); await sh.save();
  if (SO_STATUS[status]) { await SellerOrder.updateOne({ _id: sh.sellerOrder }, { status: SO_STATUS[status], $push: { statusHistory: { status: SO_STATUS[status] } } }); await syncOrderStatus(sh.order); }
  return sh;
}
export const shipmentsRouter = Router(); shipmentsRouter.use(protect);
const scope = u => u.role === 'admin' ? {} : u.role === 'seller' ? { seller: u._id } : u.role === 'delivery' ? { deliveryPartner: u._id } : null;
shipmentsRouter.get('/', asyncHandler(async (req, res) => { const f = scope(req.user); if (!f) throw new ApiError(403, 'Not allowed'); ok(res, await Shipment.find({ ...f, ...(req.query.status && { status: req.query.status }) }).sort('-createdAt').populate(POP).limit(200)); }));
shipmentsRouter.get('/:id', asyncHandler(async (req, res) => { const f = scope(req.user); if (!f) throw new ApiError(403, 'Not allowed'); const s = await Shipment.findOne({ _id: req.params.id, ...f }).populate(POP); if (!s) throw new ApiError(404, 'Shipment not found'); ok(res, s); }));
shipmentsRouter.get('/:id/tracking', asyncHandler(async (req, res) => { const f = scope(req.user); if (!f) throw new ApiError(403, 'Not allowed'); const s = await Shipment.findOne({ _id: req.params.id, ...f }); if (!s) throw new ApiError(404, 'Shipment not found'); ok(res, s.tracking); }));
shipmentsRouter.patch('/:id/assign', authorize('admin'), validate(z.object({ partnerId: z.string().regex(/^[a-f\d]{24}$/i).optional() })), asyncHandler(async (req, res) => {
  const sh = await Shipment.findById(req.params.id); if (!sh) throw new ApiError(404, 'Shipment not found');
  let partner = req.body.partnerId && await User.findOne({ _id: req.body.partnerId, role: 'delivery', accountStatus: 'active' });
  if (!partner) { // auto-assign: the active partner with the fewest open deliveries
    const partners = await User.find({ role: 'delivery', accountStatus: 'active' }); if (!partners.length) throw new ApiError(400, 'No delivery partners available. Create one first.', 'NO_PARTNER');
    const load = await Shipment.aggregate([{ $match: { status: { $in: ['assigned', 'picked_up', 'in_transit', 'out_for_delivery'] } } }, { $group: { _id: '$deliveryPartner', n: { $sum: 1 } } }]);
    const n = id => load.find(l => String(l._id) === String(id))?.n || 0; partner = partners.sort((a, b) => n(a._id) - n(b._id))[0];
  }
  if (!['pending', 'assigned'].includes(sh.status)) throw new ApiError(409, 'Shipment already in progress', 'BAD_STATE');
  sh.deliveryPartner = partner._id; sh.status = 'assigned'; sh.tracking.push({ status: 'assigned', note: `Assigned to ${partner.name}` }); await sh.save();
  await notify(partner._id, 'New delivery', `Order ${sh.orderNumber} was assigned to you.`, '/delivery/orders', 'delivery'); ok(res, sh, `Assigned to ${partner.name}`);
}));
shipmentsRouter.patch('/:id/status', validate(z.object({ status: z.enum(['picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'failed', 'returned']), note: z.string().max(200).optional() })), asyncHandler(async (req, res) => {
  const f = scope(req.user); if (!f || req.user.role === 'seller') throw new ApiError(403, 'Not allowed');
  const sh = await Shipment.findOne({ _id: req.params.id, ...f }); if (!sh) throw new ApiError(404, 'Shipment not found');
  if (req.body.status === 'failed' && !req.body.note) throw new ApiError(400, 'Please give a reason for the failed delivery');
  ok(res, await advanceShipment(sh, req.body.status, req.body.note), 'Status updated');
}));

export const deliveryRouter = Router(); deliveryRouter.use(protect, authorize('delivery'));
const ACTIVE = ['assigned', 'picked_up', 'in_transit', 'out_for_delivery', 'failed'];
deliveryRouter.get('/assignments', asyncHandler(async (req, res) => ok(res, await Shipment.find({ deliveryPartner: req.user._id, status: { $in: ACTIVE } }).sort('-updatedAt'))));
deliveryRouter.post('/orders/:id/complete', asyncHandler(async (req, res) => {
  const sh = await Shipment.findOne({ _id: req.params.id, deliveryPartner: req.user._id }); if (!sh) throw new ApiError(404, 'Assignment not found');
  ok(res, await advanceShipment(sh, 'delivered', req.body?.note || 'Delivered to customer'), 'Delivery confirmed');
}));
deliveryRouter.get('/history', asyncHandler(async (req, res) => ok(res, await Shipment.find({ deliveryPartner: req.user._id, status: { $in: ['delivered', 'returned'] } }).sort('-deliveredAt').limit(200))));
deliveryRouter.get('/dashboard', asyncHandler(async (req, res) => {
  const c = st => Shipment.countDocuments({ deliveryPartner: req.user._id, status: st });
  const [assigned, pending, delivered, failed] = await Promise.all([c({ $in: ACTIVE }), c('assigned'), c('delivered'), c('failed')]);
  ok(res, { stats: { assigned, pending, delivered, failed } });
}));
deliveryRouter.get('/earnings', asyncHandler(async (req, res) => {
  const fee = await getSetting('deliveryFee', 4000); const rows = await Shipment.find({ deliveryPartner: req.user._id, status: 'delivered' }).sort('-deliveredAt').limit(100).lean();
  ok(res, { fee, deliveries: rows.length, total: rows.length * fee, items: rows.map(s => ({ id: s._id, orderNumber: s.orderNumber, deliveredAt: s.deliveredAt, amount: fee })) });
}));
