import { Router } from 'express';
import { z } from 'zod';
import { Cart, Wishlist, Address, Product, Coupon } from '../models/index.js';
import { ApiError, asyncHandler, ok, shapeProduct } from '../utils/index.js';
import { protect, authorize, requireApprovedSeller, validate } from '../middlewares/index.js';
import { calcCart } from '../services/index.js';

const oid = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const cust = [protect, authorize('customer')];

/* ---------- cart ---------- */
export const cartRouter = Router();
const cartView = async (userId, code) => {
  const c = await calcCart(userId, code);
  return { items: c.lines.map(l => ({ id: String(l.product._id), quantity: l.quantity, variant: l.variant, lineTotal: l.subtotal, product: shapeProduct(l.product) })), subtotal: c.subtotal, discount: c.discount, shippingFee: c.shippingFee, total: c.total, coupon: c.coupon?.code || null, couponError: c.couponError, issues: c.issues };
};
cartRouter.use(...cust);
cartRouter.get('/', asyncHandler(async (req, res) => ok(res, await cartView(req.user._id, req.query.coupon))));
cartRouter.post('/items', validate(z.object({ productId: oid, quantity: z.number().int().min(1).max(20).default(1), variant: z.object({ size: z.string().optional(), color: z.string().optional() }).optional() })), asyncHandler(async (req, res) => {
  const { productId, quantity, variant } = req.body;
  const p = await Product.findOne({ _id: productId, status: 'approved' }); if (!p) throw new ApiError(404, 'Product not available', 'NOT_FOUND');
  if (p.stock < 1) throw new ApiError(409, 'This product is out of stock', 'OUT_OF_STOCK');
  const cart = (await Cart.findOne({ user: req.user._id })) || new Cart({ user: req.user._id, items: [] });
  const ex = cart.items.find(i => String(i.product) === productId);
  if (ex) ex.quantity = Math.min(ex.quantity + quantity, 20, p.stock); else cart.items.push({ product: productId, quantity: Math.min(quantity, p.stock), variant });
  await cart.save(); ok(res, await cartView(req.user._id), 'Added to cart');
}));
cartRouter.patch('/items/:productId', validate(z.object({ quantity: z.number().int().min(1).max(20) })), asyncHandler(async (req, res) => {
  const p = await Product.findById(req.params.productId); const cart = await Cart.findOne({ user: req.user._id }); const it = cart?.items.find(i => String(i.product) === req.params.productId);
  if (!it || !p) throw new ApiError(404, 'Item not in cart', 'NOT_FOUND'); it.quantity = Math.min(req.body.quantity, Math.max(p.stock, 1)); await cart.save(); ok(res, await cartView(req.user._id));
}));
cartRouter.delete('/items/:productId', asyncHandler(async (req, res) => { await Cart.updateOne({ user: req.user._id }, { $pull: { items: { product: req.params.productId } } }); ok(res, await cartView(req.user._id)); }));
cartRouter.delete('/clear', asyncHandler(async (req, res) => { await Cart.updateOne({ user: req.user._id }, { $set: { items: [] } }); ok(res, await cartView(req.user._id)); }));
cartRouter.post('/validate', asyncHandler(async (req, res) => { const c = await calcCart(req.user._id); ok(res, { valid: c.lines.length > 0 && !c.issues.length, issues: c.issues }); }));

/* ---------- wishlist ---------- */
export const wishlistRouter = Router();
wishlistRouter.use(...cust);
const wl = async uid => { const w = await Wishlist.findOne({ user: uid }).populate({ path: 'products', populate: [{ path: 'category', select: 'name slug' }, { path: 'brand', select: 'name' }] }); const items = (w?.products || []).filter(p => p.status === 'approved'); return { items: items.map(shapeProduct), ids: items.map(p => String(p._id)) }; };
wishlistRouter.get('/', asyncHandler(async (req, res) => ok(res, await wl(req.user._id))));
wishlistRouter.post('/items', validate(z.object({ productId: oid })), asyncHandler(async (req, res) => { await Wishlist.updateOne({ user: req.user._id }, { $addToSet: { products: req.body.productId } }, { upsert: true }); ok(res, await wl(req.user._id), 'Saved to wishlist'); }));
wishlistRouter.delete('/items/:productId', asyncHandler(async (req, res) => { await Wishlist.updateOne({ user: req.user._id }, { $pull: { products: req.params.productId } }); ok(res, await wl(req.user._id), 'Removed from wishlist'); }));
wishlistRouter.delete('/clear', asyncHandler(async (req, res) => { await Wishlist.updateOne({ user: req.user._id }, { $set: { products: [] } }); ok(res, await wl(req.user._id)); }));

/* ---------- addresses ---------- */
export const addressRouter = Router();
addressRouter.use(...cust);
const addr = z.object({ fullName: z.string().trim().min(2), phone: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number'), line1: z.string().trim().min(3), line2: z.string().optional(), landmark: z.string().optional(),
  city: z.string().trim().min(2), state: z.string().trim().min(2), postalCode: z.string().regex(/^\d{6}$/, 'PIN code must be 6 digits'), country: z.string().default('India'), type: z.enum(['home', 'office', 'other']).default('home'), isDefault: z.boolean().optional() });
addressRouter.get('/', asyncHandler(async (req, res) => ok(res, await Address.find({ user: req.user._id }).sort('-isDefault -createdAt'))));
addressRouter.post('/', validate(addr), asyncHandler(async (req, res) => {
  const first = !(await Address.exists({ user: req.user._id })); const makeDefault = first || req.body.isDefault;
  if (makeDefault) await Address.updateMany({ user: req.user._id }, { isDefault: false });
  ok(res, await Address.create({ ...req.body, user: req.user._id, isDefault: !!makeDefault }), 'Address added', 201);
}));
addressRouter.patch('/:id', validate(addr.partial().strict()), asyncHandler(async (req, res) => {
  if (req.body.isDefault) await Address.updateMany({ user: req.user._id }, { isDefault: false });
  const a = await Address.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, req.body, { new: true }); if (!a) throw new ApiError(404, 'Address not found'); ok(res, a, 'Address updated');
}));
addressRouter.patch('/:id/default', asyncHandler(async (req, res) => { await Address.updateMany({ user: req.user._id }, { isDefault: false }); const a = await Address.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { isDefault: true }, { new: true }); if (!a) throw new ApiError(404, 'Address not found'); ok(res, a, 'Default address set'); }));
addressRouter.delete('/:id', asyncHandler(async (req, res) => { await Address.deleteOne({ _id: req.params.id, user: req.user._id }); ok(res, null, 'Address deleted'); }));

/* ---------- coupons ---------- */
export const couponRouter = Router();
const cschema = z.object({ code: z.string().trim().min(3).max(20).transform(s => s.toUpperCase()), description: z.string().optional(), type: z.enum(['percent', 'fixed']), value: z.number().int().min(1), minOrder: z.number().int().min(0).default(0),
  maxDiscount: z.number().int().min(1).optional(), expiresAt: z.coerce.date().optional(), usageLimit: z.number().int().min(1).optional(), perUserLimit: z.number().int().min(1).default(1), firstOrderOnly: z.boolean().optional(), category: oid.optional(), isActive: z.boolean().optional() })
  .refine(d => d.type !== 'percent' || d.value <= 90, { message: 'Percent discount cannot exceed 90', path: ['value'] });
couponRouter.get('/', asyncHandler(async (req, res) => ok(res, await Coupon.find({ isActive: true, seller: null, $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] }).select('code description type value minOrder maxDiscount expiresAt').lean())));
couponRouter.post('/validate', ...cust, validate(z.object({ code: z.string().min(2) })), asyncHandler(async (req, res) => { const c = await calcCart(req.user._id, req.body.code); ok(res, { valid: !c.couponError, message: c.couponError || 'Coupon applied', discount: c.discount, total: c.total }); }));
const mgr = [protect, authorize('admin', 'seller')]; const scope = req => req.user.role === 'seller' ? { seller: req.user._id } : {};
couponRouter.get('/manage', ...mgr, asyncHandler(async (req, res) => ok(res, await Coupon.find(scope(req)).sort('-createdAt'))));
couponRouter.post('/', ...mgr, validate(cschema), asyncHandler(async (req, res) => { if (req.user.role === 'seller') await new Promise((r, j) => requireApprovedSeller(req, res, e => e ? j(e) : r())); ok(res, await Coupon.create({ ...req.body, ...(req.user.role === 'seller' && { seller: req.user._id }) }), 'Coupon created', 201); }));
couponRouter.patch('/:id', ...mgr, validate(cschema.innerType().partial().strict()), asyncHandler(async (req, res) => { const c = await Coupon.findOneAndUpdate({ _id: req.params.id, ...scope(req) }, req.body, { new: true }); if (!c) throw new ApiError(404, 'Coupon not found'); ok(res, c, 'Coupon updated'); }));
couponRouter.delete('/:id', ...mgr, asyncHandler(async (req, res) => { await Coupon.updateOne({ _id: req.params.id, ...scope(req) }, { isActive: false }); ok(res, null, 'Coupon disabled'); }));
