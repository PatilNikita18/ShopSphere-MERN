import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { env, isProd } from './config/env.js';
import { connectDB } from './config/db.js';
import { User, SellerProfile, Category, Brand, Product, Coupon, Banner, CmsPage, Setting } from './models/index.js';

if (isProd) { console.error('Refusing to seed in production.'); process.exit(1); }
await connectDB();
const force = process.argv.includes('--force');
if (await User.countDocuments() && !force) { console.log('ℹ️  Database already has data. Run "npm run seed -- --force" to WIPE it and re-seed.'); process.exit(0); }
if (force) for (const m of Object.values(mongoose.connection.models)) await m.deleteMany({});

const hash = p => bcrypt.hash(p, 10);
const mk = async (name, email, phone, password, role) => User.create({ name, email, phone, password: await hash(password), role, isEmailVerified: true });
const admin = await mk('ShopSphere Admin', 'admin@shopsphere.test', '9000000001', 'Admin@12345', 'admin');
const s1 = await mk('Tech Hub Owner', 'seller@shopsphere.test', '9000000002', 'Seller@12345', 'seller');
const s2 = await mk('Urban Kart Owner', 'seller2@shopsphere.test', '9000000003', 'Seller@12345', 'seller');
await mk('Demo Customer', 'customer@shopsphere.test', '9000000004', 'Customer@12345', 'customer');
await mk('Ravi Delivery', 'delivery@shopsphere.test', '9000000005', 'Delivery@12345', 'delivery');
for (const [u, store] of [[s1, 'TechHub'], [s2, 'UrbanKart']]) await SellerProfile.create({ user: u._id, businessName: `${store} Pvt Ltd`, storeName: store, description: `Official ${store} store`, email: u.email, phone: u.phone, status: 'approved', approvedAt: new Date(), address: { line1: '1 Market Road', city: 'Pune', state: 'Maharashtra', postalCode: '411001' } });

const cats = {}; for (const [name, icon, color] of [['Electronics', '🎧', '#DBEAFE'], ['Fashion', '👟', '#FCE7F3'], ['Home', '🛋️', '#DCFCE7'], ['Beauty', '💄', '#FEF3C7'], ['Sports', '🏏', '#E0E7FF'], ['Books', '📚', '#FFE4E6']]) cats[name.toLowerCase()] = await Category.create({ name, icon, color });
const brands = {}; for (const n of ['SoundWave', 'Zenith', 'StrideX', 'Denimo', 'Velora', 'SitWell', 'Casa', 'Calm&Co', 'Glowly', 'Willow', 'FlexFit', 'Jaico', 'Penguin']) brands[n] = await Brand.create({ name: n.replace('&', ' and ') });
const P = [ // name, category, icon, ₹price, ₹mrp, rating, reviews, brand, stock, sold, featured
  ['Wireless Headphones', 'electronics', '🎧', 1999, 3499, 4.5, 1280, 'SoundWave', 40, 120, 1], ['Smart Watch Pro', 'electronics', '⌚', 3499, 5999, 4.3, 860, 'Zenith', 25, 30, 1], ['Bluetooth Speaker', 'electronics', '🔊', 1499, 2499, 4.2, 540, 'SoundWave', 0, 20, 0],
  ['Sports Sneakers', 'fashion', '👟', 2499, 3999, 4.6, 2100, 'StrideX', 60, 210, 1], ['Denim Jacket', 'fashion', '🧥', 1799, 2999, 4.1, 320, 'Denimo', 18, 12, 0], ['Leather Handbag', 'fashion', '👜', 2299, 3799, 4.4, 410, 'Velora', 12, 25, 0],
  ['Ergonomic Chair', 'home', '🪑', 7499, 11999, 4.5, 190, 'SitWell', 9, 8, 0], ['Ceramic Dinner Set', 'home', '🍽️', 1299, 1999, 4.3, 275, 'Casa', 35, 40, 0], ['Aroma Diffuser', 'home', '🕯️', 899, 1499, 4.0, 150, 'Calm&Co', 70, 90, 1],
  ['Vitamin C Serum', 'beauty', '🧴', 599, 999, 4.4, 980, 'Glowly', 120, 300, 1], ['Matte Lipstick Set', 'beauty', '💄', 749, 1199, 4.2, 430, 'Velora', 55, 15, 0], ['Cricket Bat Pro', 'sports', '🏏', 2899, 4299, 4.6, 220, 'Willow', 14, 10, 0],
  ['Yoga Mat Premium', 'sports', '🧘', 799, 1299, 4.5, 640, 'FlexFit', 90, 140, 1], ['The Psychology of Money', 'books', '📘', 349, 499, 4.8, 5200, 'Jaico', 200, 500, 1], ['Atomic Habits', 'books', '📗', 399, 599, 4.8, 8100, 'Penguin', 150, 700, 1], ['Laptop Backpack', 'fashion', '🎒', 1199, 1999, 4.3, 770, 'StrideX', 44, 18, 0]];
let i = 0;
for (const [name, c, icon, price, mrp, rating, reviews, b, stock, sold, feat] of P) {
  const s = ['electronics', 'sports', 'books'].includes(c) ? [s1, 'TechHub'] : [s2, 'UrbanKart'];
  await Product.create({ name, category: cats[c]._id, brand: brands[b]._id, icon, price: price * 100, mrp: mrp * 100, stock, soldCount: sold, ratingAverage: rating, ratingCount: reviews, isFeatured: !!feat, seller: s[0]._id, sellerName: s[1], sku: `SS-${1000 + ++i}`, status: 'approved',
    description: `${name} — quality you can rely on, backed by a 1-year seller warranty.`, sizes: c === 'fashion' ? ['S', 'M', 'L', 'XL'] : [], specs: [{ key: 'Brand', value: b }, { key: 'Warranty', value: '1 year' }] });
}
await Coupon.create([{ code: 'SAVE10', description: '10% off up to ₹500', type: 'percent', value: 10, maxDiscount: 50000, perUserLimit: 5 }, { code: 'WELCOME100', description: '₹100 off on your first order above ₹799', type: 'fixed', value: 10000, minOrder: 79900, firstOrderOnly: true }]);
await Banner.create([{ title: 'Up to 40% off electronics', position: 1 }, { title: 'Fashion week sale', position: 2 }]);
await CmsPage.create([{ slug: 'about', title: 'About ShopSphere', content: 'ShopSphere connects shoppers with trusted sellers across India.' }, { slug: 'return-policy', title: 'Return policy', type: 'policy', content: '7-day returns on most products.' }, { slug: 'faq-tracking', title: 'How do I track my order?', type: 'faq', content: 'Open My orders and choose Track.' }]);
for (const [k, v] of Object.entries({ commissionPercent: env.commission, freeShippingThreshold: 99900, shippingFee: 4900, deliveryFee: 4000, returnWindowDays: 7 })) await Setting.create({ key: k, value: v });

console.log(`\n✅ Seeded database "${mongoose.connection.name}". Demo logins (change these before going live!):
   Admin     admin@shopsphere.test     Admin@12345
   Seller    seller@shopsphere.test    Seller@12345   (also seller2@shopsphere.test)
   Customer  customer@shopsphere.test  Customer@12345
   Delivery  delivery@shopsphere.test  Delivery@12345\n`);
await mongoose.disconnect();
