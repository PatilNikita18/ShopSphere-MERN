import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { ZodError } from 'zod';
import { env, isProd } from '../config/env.js';
import { ApiError, asyncHandler } from '../utils/index.js';
import { User, SellerProfile } from '../models/index.js';

export const protect = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.ss_at || (req.headers.authorization || '').replace(/^Bearer /, '');
  if (!token) throw new ApiError(401, 'Please sign in to continue', 'NO_TOKEN');
  let payload;
  try { payload = jwt.verify(token, env.jwtSecret); }
  catch (e) { throw new ApiError(401, e.name === 'TokenExpiredError' ? 'Session expired' : 'Invalid session', e.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'BAD_TOKEN'); }
  const user = await User.findById(payload.id);
  if (!user) throw new ApiError(401, 'Account not found', 'NO_USER');
  if (user.accountStatus !== 'active') throw new ApiError(403, 'This account has been suspended', 'BLOCKED');
  req.user = user; next();
});
export const authorize = (...roles) => (req, res, next) => roles.includes(req.user?.role) ? next() : next(new ApiError(403, 'You do not have permission to do this', 'FORBIDDEN'));
export const requireVerifiedEmail = (req, res, next) => (!env.requireVerified || req.user.isEmailVerified) ? next() : next(new ApiError(403, 'Please verify your email first', 'EMAIL_NOT_VERIFIED'));
export const requireApprovedSeller = asyncHandler(async (req, res, next) => {
  const profile = await SellerProfile.findOne({ user: req.user._id });
  if (!profile || profile.status !== 'approved') throw new ApiError(403, 'Your seller account is not approved yet', 'SELLER_NOT_APPROVED');
  req.seller = profile; next();
});
export const validate = (schema, src = 'body') => (req, res, next) => {
  try { req[src] = schema.parse(req[src]); next(); }
  catch (e) { if (e instanceof ZodError) return next(new ApiError(400, e.issues[0]?.message ? `${e.issues[0].path.join('.') || 'input'}: ${e.issues[0].message}` : 'Invalid input', 'VALIDATION', e.issues.map(i => ({ field: i.path.join('.'), message: i.message })))); next(e); }
};
const clean = o => { if (o && typeof o === 'object') for (const k of Object.keys(o)) { if (k.startsWith('$') || k.includes('.')) delete o[k]; else clean(o[k]); } return o; };
export const sanitize = (req, res, next) => { clean(req.body); clean(req.query); clean(req.params); next(); };
export const globalLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: true, legacyHeaders: false });
export const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many attempts. Try again later.', code: 'RATE_LIMIT' } });
export const notFound = (req, res, next) => next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`, 'NOT_FOUND'));
export const errorHandler = (err, req, res, next) => {
  let { status = 500, message = 'Server error', code, details } = err;
  if (err.name === 'ValidationError' && err.errors) { status = 400; code = 'VALIDATION'; message = Object.values(err.errors)[0].message; }
  else if (err.name === 'CastError') { status = 400; code = 'BAD_ID'; message = 'Invalid identifier'; }
  else if (err.code === 11000) { status = 409; code = 'DUPLICATE'; message = `${Object.keys(err.keyPattern || { value: 1 })[0]} already exists`; }
  if (status >= 500) { console.error(err); if (isProd) message = 'Something went wrong'; }
  res.status(status).json({ success: false, message, code, details });
};
