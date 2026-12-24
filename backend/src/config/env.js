import 'dotenv/config';
const e = process.env;
export const env = {
  nodeEnv: e.NODE_ENV || 'development', port: +e.PORT || 5000, clientUrl: e.CLIENT_URL || 'http://localhost:5173',
  mongoUri: e.MONGODB_URI, jwtSecret: e.JWT_ACCESS_SECRET, sameSite: e.COOKIE_SAMESITE || 'lax',
  rzpKeyId: e.RAZORPAY_KEY_ID, rzpSecret: e.RAZORPAY_KEY_SECRET, rzpWebhook: e.RAZORPAY_WEBHOOK_SECRET,
  commission: +e.DEFAULT_COMMISSION_PERCENT || 10, autoApprove: e.AUTO_APPROVE_PRODUCTS === 'true', requireVerified: e.REQUIRE_VERIFIED_EMAIL === 'true',
  smtp: { host: e.SMTP_HOST, port: +e.SMTP_PORT || 587, user: e.SMTP_USER, pass: e.SMTP_PASS }, mailFrom: e.EMAIL_FROM || 'ShopSphere <no-reply@shopsphere.example>',
};
export const isProd = env.nodeEnv === 'production';
export const rzpConfigured = !!(env.rzpKeyId && env.rzpSecret && !env.rzpKeyId.includes('xxxx'));
