import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { env } from '../config/env.js';
import { Product, Category, Brand, InventoryLog, SellerProfile } from '../models/index.js';
import { ApiError, asyncHandler, ok, paginate, pageMeta, esc, shapeProduct } from '../utils/index.js';
import { protect, authorize, requireApprovedSeller, validate } from '../middlewares/index.js';

const oid = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const POP = [{ path: 'category', select: 'name slug' }, { path: 'brand', select: 'name slug' }];
const SORTS = { price_asc: { price: 1 }, price_desc: { price: -1 }, newest: { createdAt: -1 }, popular: { soldCount: -1, ratingCount: -1 }, rating: { ratingAverage: -1, ratingCount: -1 } };

export async function listProducts(q, extra = {}) {
  const { page, limit, skip } = paginate({ ...q, limit: Math.min(+q.limit || 12, 48) });
  const f = { status: 'approved', ...extra };
  if (q.search) { const rx = new RegExp(esc(String(q.search).slice(0, 60)), 'i'); const brands = await Brand.find({ name: rx }).select('_id'); f.$or = [{ name: rx }, { description: rx }, { brand: { $in: brands.map(b => b._id) } }]; }
  if (q.category) { const c = await Category.findOne({ slug: String(q.category) }); const kids = c ? await Category.find({ parent: c._id }).select('_id') : []; f.category = { $in: c ? [c._id, ...kids.map(k => k._id)] : [] }; }
  if (q.brand) { const bs = await Brand.find({ slug: { $in: String(q.brand).split(',') } }).select('_id'); f.brand = { $in: bs.map(b => b._id) }; }
  if (q.minPrice || q.maxPrice) f.price = { ...(q.minPrice && { $gte: +q.minPrice }), ...(q.maxPrice && { $lte: +q.maxPrice }) };
  if (q.rating) f.ratingAverage = { $gte: +q.rating };
  if (q.inStock === 'true') f.stock = { $gt: 0 };
  const [items, total] = await Promise.all([Product.find(f).populate(POP).sort(SORTS[q.sort] || SORTS.popular).skip(skip).limit(limit), Product.countDocuments(f)]);
  return { products: items.map(shapeProduct), pagination: pageMeta(page, limit, total) };
}
const pr = Router();
pr.get('/', asyncHandler(async (req, res) => ok(res, await listProducts(req.query))));
pr.get('/featured', asyncHandler(async (req, res) => ok(res, (await listProducts({ ...req.query, limit: 8, sort: 'popular' }, { isFeatured: true })).products)));
pr.get('/bestsellers', asyncHandler(async (req, res) => ok(res, (await listProducts({ limit: 8, sort: 'popular' })).products)));
pr.get('/new-arrivals', asyncHandler(async (req, res) => ok(res, (await listProducts({ limit: 8, sort: 'newest' })).products)));
pr.get('/search/suggestions', asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim(); if (q.length < 2) return ok(res, []);
  ok(res, (await Product.find({ status: 'approved', name: new RegExp(esc(q), 'i') }).limit(6).select('name slug icon')).map(p => ({ name: p.name, slug: p.slug, icon: p.icon })));
}));
pr.get('/:idOrSlug', asyncHandler(async (req, res) => {
  const k = req.params.idOrSlug;
  const p = await Product.findOne({ ...(mongoose.isValidObjectId(k) ? { _id: k } : { slug: k }), status: 'approved' }).populate(POP);
  if (!p) throw new ApiError(404, 'Product not found', 'NOT_FOUND');
  const similar = await Product.find({ category: p.category._id, _id: { $ne: p._id }, status: 'approved' }).populate(POP).limit(4);
  ok(res, { product: shapeProduct(p), similar: similar.map(shapeProduct) });
}));

const seller = [protect, authorize('seller'), requireApprovedSeller];
const base = {
  name: z.string().trim().min(3).max(160), description: z.string().max(5000).default(''), category: oid, brand: oid.optional().nullable(), sku: z.string().trim().min(2).max(40), icon: z.string().max(8).optional(),
  mrp: z.number().int().min(100), price: z.number().int().min(100), stock: z.number().int().min(0).max(100000), lowStockThreshold: z.number().int().min(0).optional(),
  sizes: z.array(z.string()).max(20).optional(), colors: z.array(z.string()).max(20).optional(), specs: z.array(z.object({ key: z.string(), value: z.string() })).max(30).optional(),
  images: z.array(z.object({ url: z.string().url().startsWith('https://'), publicId: z.string().optional() })).max(8).optional(),
};
pr.post('/', ...seller, validate(z.object(base)), asyncHandler(async (req, res) => {
  const p = await Product.create({ ...req.body, seller: req.user._id, sellerName: req.seller.storeName, status: env.autoApprove ? 'approved' : 'pending' });
  await InventoryLog.create({ product: p._id, seller: req.user._id, previous: 0, updated: p.stock, change: p.stock, reason: 'Initial stock', by: req.user._id });
  ok(res, shapeProduct(p), env.autoApprove ? 'Product published' : 'Product submitted for admin approval', 201);
}));
pr.patch('/:id', ...seller, validate(z.object(base).partial().strict()), asyncHandler(async (req, res) => {
  const p = await Product.findOne({ _id: req.params.id, seller: req.user._id }); if (!p) throw new ApiError(404, 'Product not found', 'NOT_FOUND');
  const { stock, ...rest } = req.body; Object.assign(p, rest); // whitelist enforced by zod .strict(); stock has its own endpoint (logged)
  if (stock !== undefined) { await InventoryLog.create({ product: p._id, seller: req.user._id, previous: p.stock, updated: stock, change: stock - p.stock, reason: 'Edited', by: req.user._id }); p.stock = stock; }
  if (['rejected'].includes(p.status)) p.status = 'pending';
  await p.save(); ok(res, shapeProduct(p), 'Product updated');
}));
pr.patch('/:id/stock', ...seller, validate(z.object({ stock: z.number().int().min(0).max(100000), reason: z.string().max(100).optional() })), asyncHandler(async (req, res) => {
  const before = await Product.findOneAndUpdate({ _id: req.params.id, seller: req.user._id }, { $set: { stock: req.body.stock } }, { new: false });
  if (!before) throw new ApiError(404, 'Product not found', 'NOT_FOUND');
  await InventoryLog.create({ product: before._id, seller: req.user._id, previous: before.stock, updated: req.body.stock, change: req.body.stock - before.stock, reason: req.body.reason || 'Manual adjustment', by: req.user._id });
  ok(res, { stock: req.body.stock }, 'Stock updated');
}));
pr.delete('/:id', ...seller, asyncHandler(async (req, res) => {
  const p = await Product.findOneAndUpdate({ _id: req.params.id, seller: req.user._id }, { status: 'archived' }); if (!p) throw new ApiError(404, 'Product not found', 'NOT_FOUND'); ok(res, null, 'Product archived');
}));
export const productsRouter = pr;

const crud = (Model, label) => {
  const r = Router(); const admin = [protect, authorize('admin')];
  r.get('/', asyncHandler(async (req, res) => ok(res, await Model.find({ isActive: true }).sort('name').lean())));
  r.get('/:slug', asyncHandler(async (req, res) => { const d = await Model.findOne({ slug: req.params.slug }); if (!d) throw new ApiError(404, `${label} not found`, 'NOT_FOUND'); ok(res, d); }));
  r.post('/', ...admin, asyncHandler(async (req, res) => ok(res, await Model.create(pick(req.body, label)), `${label} created`, 201)));
  r.patch('/:id', ...admin, asyncHandler(async (req, res) => { const d = await Model.findByIdAndUpdate(req.params.id, pick(req.body, label), { new: true, runValidators: true }); if (!d) throw new ApiError(404, `${label} not found`); ok(res, d, `${label} updated`); }));
  r.delete('/:id', ...admin, asyncHandler(async (req, res) => { await Model.findByIdAndUpdate(req.params.id, { isActive: false }); ok(res, null, `${label} archived`); }));
  return r;
};
const pick = (b, label) => label === 'Category' ? { name: b.name, parent: b.parent || null, icon: b.icon, color: b.color, isActive: b.isActive } : { name: b.name, logo: b.logo, isActive: b.isActive };
export const categoriesRouter = crud(Category, 'Category');
export const brandsRouter = crud(Brand, 'Brand');
