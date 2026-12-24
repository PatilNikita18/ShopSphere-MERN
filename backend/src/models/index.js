import mongoose from 'mongoose';
import { slugify, rand } from '../utils/index.js';
const { Schema, model } = mongoose;
const ObjectId = Schema.Types.ObjectId;
const paise = { type: Number, min: 0, validate: { validator: Number.isInteger, message: 'must be an integer (paise)' } };
const ref = (r, extra = {}) => ({ type: ObjectId, ref: r, ...extra });
const T = { timestamps: true };

export const ORDER_STATUS = ['pending', 'confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'];

export const User = model('User', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: { type: String, unique: true, sparse: true, trim: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ['customer', 'seller', 'admin', 'delivery'], default: 'customer', index: true },
  isEmailVerified: { type: Boolean, default: false }, isPhoneVerified: { type: Boolean, default: false },
  accountStatus: { type: String, enum: ['active', 'blocked'], default: 'active' },
  profileImage: String, failedLogins: { type: Number, default: 0 }, lockUntil: Date,
}, { ...T, toJSON: { transform: (_, r) => { delete r.password; delete r.failedLogins; delete r.lockUntil; delete r.__v; return r; } } }));

export const Session = model('Session', new Schema({
  user: ref('User', { index: true, required: true }), refreshHash: { type: String, required: true }, userAgent: String, ip: String,
  revoked: { type: Boolean, default: false }, expiresAt: { type: Date, required: true, index: { expires: 0 } },
}, T));

export const Token = model('Token', new Schema({
  user: ref('User', { required: true }), type: { type: String, enum: ['email', 'reset'], required: true }, tokenHash: { type: String, required: true, index: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
}));

export const SellerProfile = model('SellerProfile', new Schema({
  user: ref('User', { unique: true, required: true }), businessName: { type: String, required: true }, storeName: { type: String, required: true },
  description: String, email: String, phone: String, businessType: String, gstNumber: String, panNumber: String, logo: String, banner: String,
  address: { line1: String, city: String, state: String, postalCode: String },
  bank: { accountHolder: String, accountLast4: String, ifsc: String },
  documents: [{ name: String, url: String }],
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true }, rejectionReason: String,
  commissionRate: Number, approvedAt: Date,
}, T));

export const Category = model('Category', new Schema({
  name: { type: String, required: true }, slug: { type: String, unique: true }, parent: ref('Category', { default: null }), icon: { type: String, default: '🛍️' }, color: { type: String, default: '#DBEAFE' }, isActive: { type: Boolean, default: true },
}, T).pre('validate', function (n) { if (!this.slug && this.name) this.slug = slugify(this.name); n(); }));

export const Brand = model('Brand', new Schema({
  name: { type: String, required: true }, slug: { type: String, unique: true }, logo: String, isActive: { type: Boolean, default: true },
}, T).pre('validate', function (n) { if (!this.slug && this.name) this.slug = slugify(this.name); n(); }));

const productSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 160 }, slug: { type: String, unique: true }, description: { type: String, default: '' },
  seller: ref('User', { required: true, index: true }), sellerName: String, category: ref('Category', { required: true, index: true }), brand: ref('Brand'),
  sku: { type: String, required: true, unique: true }, icon: { type: String, default: '📦' }, images: [{ url: String, publicId: String }],
  mrp: { ...paise, required: true }, price: { ...paise, required: true }, stock: { type: Number, min: 0, default: 0, validate: Number.isInteger }, lowStockThreshold: { type: Number, default: 10 },
  sizes: [String], colors: [String], specs: [{ key: String, value: String }],
  status: { type: String, enum: ['draft', 'pending', 'approved', 'rejected', 'inactive', 'archived'], default: 'pending', index: true }, rejectionReason: String,
  isFeatured: { type: Boolean, default: false }, soldCount: { type: Number, default: 0 }, ratingAverage: { type: Number, default: 0 }, ratingCount: { type: Number, default: 0 },
}, T);
productSchema.index({ name: 'text', description: 'text' }); productSchema.index({ status: 1, price: 1 }); productSchema.index({ status: 1, createdAt: -1 });
productSchema.pre('validate', function (n) { if (!this.slug && this.name) this.slug = `${slugify(this.name)}-${rand(3)}`; if (this.price > this.mrp) this.invalidate('price', 'price cannot exceed MRP'); n(); });
export const Product = model('Product', productSchema);

export const Cart = model('Cart', new Schema({
  user: ref('User', { unique: true, required: true }),
  items: [{ _id: false, product: ref('Product', { required: true }), quantity: { type: Number, min: 1, max: 20, default: 1 }, variant: { size: String, color: String } }],
}, T));
export const Wishlist = model('Wishlist', new Schema({ user: ref('User', { unique: true, required: true }), products: [ref('Product')] }, T));
export const Address = model('Address', new Schema({
  user: ref('User', { required: true, index: true }), fullName: { type: String, required: true }, phone: { type: String, required: true }, line1: { type: String, required: true }, line2: String, landmark: String,
  city: { type: String, required: true }, state: { type: String, required: true }, postalCode: { type: String, required: true }, country: { type: String, default: 'India' },
  type: { type: String, enum: ['home', 'office', 'other'], default: 'home' }, isDefault: { type: Boolean, default: false },
}, T));

export const Counter = model('Counter', new Schema({ _id: String, seq: { type: Number, default: 0 } }));
const history = [{ _id: false, status: String, at: { type: Date, default: Date.now }, note: String }];
export const Order = model('Order', new Schema({
  orderNumber: { type: String, unique: true }, customer: ref('User', { required: true, index: true }),
  items: [{ _id: false, product: ref('Product'), seller: ref('User'), name: String, icon: String, image: String, quantity: Number, unitPrice: paise, subtotal: paise }],
  shippingAddress: { fullName: String, phone: String, line1: String, line2: String, city: String, state: String, postalCode: String, country: String },
  subtotal: paise, discount: paise, shippingFee: paise, tax: paise, totalAmount: paise, couponCode: String, couponId: ref('Coupon'),
  paymentMethod: { type: String, enum: ['razorpay', 'cod'], required: true }, paymentStatus: { type: String, enum: ['pending', 'paid', 'failed', 'cod_pending', 'refunded'], default: 'pending' },
  orderStatus: { type: String, enum: ORDER_STATUS, default: 'pending', index: true }, statusHistory: history, expiresAt: Date, deliveredAt: Date,
}, T));
export const SellerOrder = model('SellerOrder', new Schema({
  order: ref('Order', { required: true, index: true }), orderNumber: String, seller: ref('User', { required: true, index: true }),
  items: [{ _id: false, product: ref('Product'), name: String, icon: String, quantity: Number, unitPrice: paise, subtotal: paise }],
  subtotal: paise, discountShare: paise, commissionRate: Number, commission: paise, sellerEarning: paise,
  status: { type: String, enum: ORDER_STATUS, default: 'pending' }, settled: { type: Boolean, default: false }, statusHistory: history,
}, T));
export const Payment = model('Payment', new Schema({
  user: ref('User', { required: true, index: true }), order: ref('Order', { required: true, index: true }), gateway: { type: String, default: 'razorpay' },
  gatewayOrderId: { type: String, unique: true, sparse: true }, gatewayPaymentId: String, amount: paise, currency: { type: String, default: 'INR' },
  status: { type: String, enum: ['created', 'paid', 'failed', 'refunded'], default: 'created' }, method: String, verifiedAt: Date, failureReason: String,
}, T));
export const PaymentEvent = model('PaymentEvent', new Schema({ eventId: { type: String, unique: true, required: true }, type: String, payload: Schema.Types.Mixed }, T));
export const InventoryLog = model('InventoryLog', new Schema({
  product: ref('Product', { index: true }), seller: ref('User'), previous: Number, updated: Number, change: Number, reason: String, order: ref('Order'), by: ref('User'),
}, T));
export const Coupon = model('Coupon', new Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true }, description: String, type: { type: String, enum: ['percent', 'fixed'], required: true },
  value: { type: Number, required: true, min: 1 }, minOrder: { ...paise, default: 0 }, maxDiscount: paise, startsAt: Date, expiresAt: Date, usageLimit: Number, perUserLimit: { type: Number, default: 1 },
  usedCount: { type: Number, default: 0 }, seller: ref('User'), category: ref('Category'), firstOrderOnly: { type: Boolean, default: false }, isActive: { type: Boolean, default: true },
}, T));
export const CouponUsage = model('CouponUsage', new Schema({ coupon: ref('Coupon', { index: true }), user: ref('User', { index: true }), order: ref('Order') }, T));
export const Review = model('Review', new Schema({
  product: ref('Product', { required: true, index: true }), user: ref('User', { required: true }), order: ref('Order'), rating: { type: Number, min: 1, max: 5, required: true }, comment: { type: String, maxlength: 1500 },
  verifiedPurchase: Boolean, sellerReply: String, isReported: { type: Boolean, default: false }, reportReason: String, status: { type: String, enum: ['visible', 'hidden'], default: 'visible' },
}, T).index({ product: 1, user: 1 }, { unique: true }));
export const Shipment = model('Shipment', new Schema({
  order: ref('Order', { index: true }), sellerOrder: ref('SellerOrder', { unique: true }), orderNumber: String, seller: ref('User', { index: true }), deliveryPartner: ref('User', { index: true }),
  status: { type: String, enum: ['pending', 'assigned', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'failed', 'returned'], default: 'pending' },
  address: Schema.Types.Mixed, cod: Boolean, codAmount: paise, failedReason: String, tracking: [{ _id: false, status: String, at: { type: Date, default: Date.now }, note: String }], deliveredAt: Date,
}, T));
export const ReturnRequest = model('ReturnRequest', new Schema({
  order: ref('Order', { required: true }), product: ref('Product', { required: true }), user: ref('User', { required: true, index: true }), seller: ref('User', { index: true }),
  quantity: { type: Number, default: 1 }, reason: { type: String, required: true }, description: String, images: [String], refundAmount: paise,
  status: { type: String, enum: ['requested', 'approved', 'rejected', 'received', 'refunded'], default: 'requested' }, decisionNote: String,
}, T));
export const Refund = model('Refund', new Schema({
  order: ref('Order'), payment: ref('Payment'), returnRequest: ref('ReturnRequest'), user: ref('User', { index: true }), amount: paise, reason: String,
  method: { type: String, enum: ['razorpay', 'manual'], default: 'manual' }, gatewayRefundId: String,
  status: { type: String, enum: ['pending', 'initiated', 'processed', 'failed'], default: 'pending' }, failureReason: String,
}, T));
export const Notification = model('Notification', new Schema({ user: ref('User', { required: true, index: true }), title: String, message: String, type: { type: String, default: 'info' }, link: String, isRead: { type: Boolean, default: false } }, T));
export const SupportTicket = model('SupportTicket', new Schema({
  user: ref('User', { required: true, index: true }), subject: { type: String, required: true }, category: { type: String, default: 'general' }, priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
  status: { type: String, enum: ['open', 'pending', 'resolved', 'closed'], default: 'open' }, messages: [{ _id: false, sender: ref('User'), role: String, text: String, at: { type: Date, default: Date.now } }],
}, T));
export const Banner = model('Banner', new Schema({ title: { type: String, required: true }, image: String, link: String, position: { type: Number, default: 1 }, isActive: { type: Boolean, default: true } }, T));
export const CmsPage = model('CmsPage', new Schema({ slug: { type: String, unique: true, required: true }, title: { type: String, required: true }, content: String, type: { type: String, enum: ['page', 'faq', 'policy'], default: 'page' }, isPublished: { type: Boolean, default: true } }, T));
export const AuditLog = model('AuditLog', new Schema({ admin: ref('User', { index: true }), action: String, entity: String, entityId: String, meta: Schema.Types.Mixed }, T));
export const Setting = model('Setting', new Schema({ key: { type: String, unique: true }, value: Schema.Types.Mixed }, T));
export const SellerPayout = model('SellerPayout', new Schema({
  seller: ref('User', { required: true, index: true }), amount: { ...paise, required: true }, status: { type: String, enum: ['pending', 'paid'], default: 'pending' }, reference: String, note: String, paidAt: Date,
}, T));
