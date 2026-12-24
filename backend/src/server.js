import mongoose from 'mongoose';
import app from './app.js';
import { env, rzpConfigured } from './config/env.js';
import { connectDB } from './config/db.js';
import { Order, Payment } from './models/index.js';
import { cancelOrder } from './services/index.js';

for (const k of ['mongoUri', 'jwtSecret']) if (!env[k]) { console.error(`❌ Missing ${k === 'mongoUri' ? 'MONGODB_URI' : 'JWT_ACCESS_SECRET'} in backend/.env`); process.exit(1); }
await connectDB();
console.log(rzpConfigured ? '💳 Razorpay: configured' : '💳 Razorpay: NOT configured (Cash on Delivery still works)');

// release stock for online orders that were never paid (every 5 minutes)
setInterval(async () => {
  try {
    const stale = await Order.find({ paymentMethod: 'razorpay', paymentStatus: 'pending', orderStatus: 'pending', expiresAt: { $lt: new Date() } }).limit(50);
    for (const o of stale) { await cancelOrder(o, 'Payment not completed in time'); o.paymentStatus = 'failed'; await o.save(); await Payment.updateMany({ order: o._id, status: 'created' }, { status: 'failed', failureReason: 'Expired' }); }
    if (stale.length) console.log(`🧹 Released ${stale.length} unpaid order(s)`);
  } catch (e) { console.error('expiry job failed', e.message); }
}, 5 * 60e3).unref();

const server = app.listen(env.port, () => console.log(`🚀 ShopSphere API → http://localhost:${env.port}/api/v1/health`));
const stop = () => server.close(() => mongoose.disconnect().then(() => process.exit(0)));
process.on('SIGINT', stop); process.on('SIGTERM', stop);
