import crypto from 'crypto';
export class ApiError extends Error {
  constructor(status, message, code, details) { super(message); this.status = status; this.code = code; this.details = details; }
}
export const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
export const ok = (res, data = null, message = 'OK', status = 200) => res.status(status).json({ success: true, message, data });
export const sha256 = s => crypto.createHash('sha256').update(String(s)).digest('hex');
export const rand = (n = 32) => crypto.randomBytes(n).toString('hex');
export const slugify = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
export const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const paginate = q => { const page = Math.max(1, parseInt(q.page) || 1); const limit = Math.min(100, Math.max(1, parseInt(q.limit) || 20)); return { page, limit, skip: (page - 1) * limit }; };
export const pageMeta = (page, limit, total) => ({ currentPage: page, totalPages: Math.max(1, Math.ceil(total / limit)), total, limit });
export const safeEqual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
export function shapeProduct(p) {
  const o = p.toObject ? p.toObject() : p;
  const fresh = Date.now() - new Date(o.createdAt).getTime() < 14 * 864e5;
  return { id: String(o._id), slug: o.slug, name: o.name, description: o.description, icon: o.icon, images: o.images || [], category: o.category?.slug || null, categoryName: o.category?.name || null,
    brand: o.brand?.name || null, mrp: o.mrp, price: o.price, rating: o.ratingAverage, reviews: o.ratingCount, stock: o.stock, seller: o.sellerName, sellerId: String(o.seller?._id || o.seller),
    sku: o.sku, status: o.status, sizes: o.sizes || [], colors: o.colors || [], specs: o.specs || [], tag: o.soldCount >= 50 ? 'bestseller' : fresh ? 'new' : '', createdAt: o.createdAt };
}
