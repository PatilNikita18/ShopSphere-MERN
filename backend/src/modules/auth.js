import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { env, isProd } from '../config/env.js';
import { User, Session, Token } from '../models/index.js';
import { ApiError, asyncHandler, ok, rand, sha256 } from '../utils/index.js';
import { protect, validate, authLimiter } from '../middlewares/index.js';
import { sendMail } from '../services/index.js';

const r = Router();
const COOKIE = { httpOnly: true, secure: isProd || env.sameSite === 'none', sameSite: env.sameSite };
const HOME = { customer: '/account', seller: '/seller', admin: '/admin', delivery: '/delivery' };
const REFRESH_MS = 7 * 864e5;
const pw = z.string().min(8, 'Password must be at least 8 characters').regex(/[A-Za-z]/, 'Password needs a letter').regex(/\d/, 'Password needs a number');

async function startSession(req, res, user) {
  const raw = rand(48);
  const s = await Session.create({ user: user._id, refreshHash: sha256(raw), userAgent: req.headers['user-agent'], ip: req.ip, expiresAt: new Date(Date.now() + REFRESH_MS) });
  issueAccess(res, user, `${s._id}.${raw}`);
}
function issueAccess(res, user, refreshCookie) {
  res.cookie('ss_at', jwt.sign({ id: user._id, role: user.role }, env.jwtSecret, { expiresIn: '15m' }), { ...COOKIE, maxAge: 15 * 60e3 });
  if (refreshCookie) res.cookie('ss_rt', refreshCookie, { ...COOKIE, path: '/api/v1/auth', maxAge: REFRESH_MS });
}
async function sendVerification(user) {
  const raw = rand(32);
  await Token.deleteMany({ user: user._id, type: 'email' });
  await Token.create({ user: user._id, type: 'email', tokenHash: sha256(raw), expiresAt: new Date(Date.now() + 24 * 36e5) });
  await sendMail(user.email, 'Verify your ShopSphere email', `Hi ${user.name}, verify your email: ${env.clientUrl}/verify-email?token=${raw}`);
}

r.post('/register', authLimiter, validate(z.object({
  name: z.string().trim().min(2).max(80), email: z.string().trim().toLowerCase().email(), phone: z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number'),
  password: pw, confirmPassword: z.string(), terms: z.literal(true, { errorMap: () => ({ message: 'Please accept the terms' }) }),
}).refine(d => d.password === d.confirmPassword, { message: 'Passwords do not match', path: ['confirmPassword'] })), asyncHandler(async (req, res) => {
  const { name, email, phone, password } = req.body;
  if (await User.findOne({ $or: [{ email }, { phone }] })) throw new ApiError(409, 'An account with this email or phone already exists', 'DUPLICATE');
  const user = await User.create({ name, email, phone, password: await bcrypt.hash(password, 12), role: 'customer' }); // role is ALWAYS customer on public signup
  await sendVerification(user); await startSession(req, res, user);
  ok(res, { user, redirect: HOME.customer }, 'Account created', 201);
}));

r.post('/login', authLimiter, validate(z.object({ identifier: z.string().trim().min(3), password: z.string().min(1) })), asyncHandler(async (req, res) => {
  const { identifier, password } = req.body;
  const user = await User.findOne({ $or: [{ email: identifier.toLowerCase() }, { phone: identifier }] }).select('+password');
  if (user?.lockUntil && user.lockUntil > new Date()) throw new ApiError(423, 'Too many failed attempts. Try again in a few minutes.', 'LOCKED');
  if (!user || !(await bcrypt.compare(password, user.password))) {
    if (user) { user.failedLogins += 1; if (user.failedLogins >= 5) { user.lockUntil = new Date(Date.now() + 15 * 60e3); user.failedLogins = 0; } await user.save(); }
    throw new ApiError(401, 'Incorrect email/phone or password', 'BAD_CREDENTIALS');
  }
  if (user.accountStatus !== 'active') throw new ApiError(403, 'This account has been suspended', 'BLOCKED');
  user.failedLogins = 0; user.lockUntil = undefined; await user.save();
  await startSession(req, res, user);
  ok(res, { user, redirect: HOME[user.role] }, 'Signed in');
}));

r.post('/refresh', asyncHandler(async (req, res) => {
  const [sid, raw] = String(req.cookies?.ss_rt || '').split('.');
  if (!raw || !mongoose.isValidObjectId(sid)) throw new ApiError(401, 'Please sign in again', 'NO_REFRESH');
  const s = await Session.findById(sid);
  if (!s || s.revoked || s.expiresAt < new Date()) throw new ApiError(401, 'Session ended. Please sign in again.', 'SESSION_ENDED');
  if (s.refreshHash !== sha256(raw)) { await Session.updateMany({ user: s.user }, { revoked: true }); throw new ApiError(401, 'Session invalid. Please sign in again.', 'TOKEN_REUSE'); } // rotation reuse detection
  const user = await User.findById(s.user); if (!user || user.accountStatus !== 'active') throw new ApiError(401, 'Account unavailable', 'NO_USER');
  const next = rand(48); s.refreshHash = sha256(next); s.expiresAt = new Date(Date.now() + REFRESH_MS); await s.save();
  issueAccess(res, user, `${s._id}.${next}`); ok(res, { user });
}));

r.post('/logout', asyncHandler(async (req, res) => {
  const [sid] = String(req.cookies?.ss_rt || '').split('.');
  if (mongoose.isValidObjectId(sid)) await Session.updateOne({ _id: sid }, { revoked: true });
  res.clearCookie('ss_at', COOKIE); res.clearCookie('ss_rt', { ...COOKIE, path: '/api/v1/auth' }); ok(res, null, 'Signed out');
}));
r.get('/me', protect, (req, res) => ok(res, { user: req.user, redirect: HOME[req.user.role] }));

r.post('/verify-email', validate(z.object({ token: z.string().min(10) })), asyncHandler(async (req, res) => {
  const t = await Token.findOne({ type: 'email', tokenHash: sha256(req.body.token), expiresAt: { $gt: new Date() } });
  if (!t) throw new ApiError(400, 'This verification link is invalid or has expired', 'BAD_TOKEN');
  await User.updateOne({ _id: t.user }, { isEmailVerified: true }); await Token.deleteMany({ user: t.user, type: 'email' }); ok(res, null, 'Email verified');
}));
r.post('/resend-verification', protect, asyncHandler(async (req, res) => {
  if (req.user.isEmailVerified) return ok(res, null, 'Already verified'); await sendVerification(req.user); ok(res, null, 'Verification email sent');
}));
r.post('/forgot-password', authLimiter, validate(z.object({ email: z.string().trim().toLowerCase().email() })), asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email });
  if (user) { const raw = rand(32); await Token.deleteMany({ user: user._id, type: 'reset' }); await Token.create({ user: user._id, type: 'reset', tokenHash: sha256(raw), expiresAt: new Date(Date.now() + 30 * 60e3) }); await sendMail(user.email, 'Reset your ShopSphere password', `Reset link (valid 30 min): ${env.clientUrl}/reset-password/${raw}`); }
  ok(res, null, 'If that email exists, a reset link has been sent'); // same response either way
}));
r.post('/reset-password', authLimiter, validate(z.object({ token: z.string().min(10), password: pw })), asyncHandler(async (req, res) => {
  const t = await Token.findOne({ type: 'reset', tokenHash: sha256(req.body.token), expiresAt: { $gt: new Date() } });
  if (!t) throw new ApiError(400, 'This reset link is invalid or has expired', 'BAD_TOKEN');
  await User.updateOne({ _id: t.user }, { password: await bcrypt.hash(req.body.password, 12), failedLogins: 0, $unset: { lockUntil: 1 } });
  await Token.deleteMany({ user: t.user, type: 'reset' }); await Session.updateMany({ user: t.user }, { revoked: true }); ok(res, null, 'Password updated. Please sign in.');
}));
r.patch('/change-password', protect, validate(z.object({ currentPassword: z.string(), newPassword: pw })), asyncHandler(async (req, res) => {
  const u = await User.findById(req.user._id).select('+password');
  if (!(await bcrypt.compare(req.body.currentPassword, u.password))) throw new ApiError(400, 'Current password is incorrect', 'BAD_PASSWORD');
  u.password = await bcrypt.hash(req.body.newPassword, 12); await u.save(); ok(res, null, 'Password changed');
}));
r.get('/sessions', protect, asyncHandler(async (req, res) => {
  const [cur] = String(req.cookies?.ss_rt || '').split('.');
  const list = await Session.find({ user: req.user._id, revoked: false, expiresAt: { $gt: new Date() } }).sort('-updatedAt').select('userAgent ip updatedAt');
  ok(res, list.map(s => ({ id: s._id, userAgent: s.userAgent, ip: s.ip, lastActive: s.updatedAt, current: String(s._id) === cur })));
}));
r.delete('/sessions/:id', protect, asyncHandler(async (req, res) => { await Session.updateOne({ _id: req.params.id, user: req.user._id }, { revoked: true }); ok(res, null, 'Session revoked'); }));
export default r;
