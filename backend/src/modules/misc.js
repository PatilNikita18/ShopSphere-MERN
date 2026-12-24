import { Router } from 'express';
import { z } from 'zod';
import { User, Notification, SupportTicket, CmsPage, Banner } from '../models/index.js';
import { ApiError, asyncHandler, ok, paginate, pageMeta } from '../utils/index.js';
import { protect, authorize, validate } from '../middlewares/index.js';
import { notify } from '../services/index.js';

export const usersRouter = Router(); usersRouter.use(protect);
usersRouter.patch('/me', validate(z.object({ name: z.string().trim().min(2).max(80).optional(), phone: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number').optional(), profileImage: z.string().url().startsWith('https://').optional() }).strict()), asyncHandler(async (req, res) => {
  Object.assign(req.user, req.body); await req.user.save(); ok(res, req.user, 'Profile updated'); // role / status can never be changed here (zod .strict())
}));

export const notificationsRouter = Router(); notificationsRouter.use(protect);
notificationsRouter.get('/', asyncHandler(async (req, res) => { const { page, limit, skip } = paginate(req.query); const f = { user: req.user._id }; const [items, total] = await Promise.all([Notification.find(f).sort('-createdAt').skip(skip).limit(limit), Notification.countDocuments(f)]); ok(res, { items, pagination: pageMeta(page, limit, total) }); }));
notificationsRouter.get('/unread-count', asyncHandler(async (req, res) => ok(res, { count: await Notification.countDocuments({ user: req.user._id, isRead: false }) })));
notificationsRouter.patch('/read-all', asyncHandler(async (req, res) => { await Notification.updateMany({ user: req.user._id, isRead: false }, { isRead: true }); ok(res, null, 'All marked as read'); }));
notificationsRouter.patch('/:id/read', asyncHandler(async (req, res) => { await Notification.updateOne({ _id: req.params.id, user: req.user._id }, { isRead: true }); ok(res, null, 'Marked as read'); }));
notificationsRouter.delete('/:id', asyncHandler(async (req, res) => { await Notification.deleteOne({ _id: req.params.id, user: req.user._id }); ok(res, null, 'Deleted'); }));

export const supportRouter = Router(); supportRouter.use(protect);
const own = req => req.user.role === 'admin' ? {} : { user: req.user._id };
supportRouter.post('/tickets', validate(z.object({ subject: z.string().trim().min(3).max(120), category: z.string().max(40).default('general'), message: z.string().trim().min(5).max(3000), priority: z.enum(['low', 'medium', 'high']).default('medium') })), asyncHandler(async (req, res) => {
  const t = await SupportTicket.create({ user: req.user._id, subject: req.body.subject, category: req.body.category, priority: req.body.priority, messages: [{ sender: req.user._id, role: req.user.role, text: req.body.message }] }); ok(res, t, 'Ticket created', 201);
}));
supportRouter.get('/tickets', asyncHandler(async (req, res) => ok(res, await SupportTicket.find(own(req)).sort('-updatedAt').populate('user', 'name role').limit(200))));
supportRouter.get('/tickets/:id', asyncHandler(async (req, res) => { const t = await SupportTicket.findOne({ _id: req.params.id, ...own(req) }).populate('messages.sender', 'name'); if (!t) throw new ApiError(404, 'Ticket not found'); ok(res, t); }));
supportRouter.post('/tickets/:id/messages', validate(z.object({ text: z.string().trim().min(1).max(3000) })), asyncHandler(async (req, res) => {
  const t = await SupportTicket.findOne({ _id: req.params.id, ...own(req) }); if (!t) throw new ApiError(404, 'Ticket not found');
  t.messages.push({ sender: req.user._id, role: req.user.role, text: req.body.text }); if (req.user.role === 'admin') { t.status = 'pending'; await notify(t.user, 'Support replied', `New reply on “${t.subject}”`, '/account/support', 'support'); } else t.status = 'open';
  await t.save(); ok(res, t, 'Message sent');
}));
supportRouter.patch('/tickets/:id/status', validate(z.object({ status: z.enum(['open', 'pending', 'resolved', 'closed']) })), asyncHandler(async (req, res) => {
  const t = await SupportTicket.findOneAndUpdate({ _id: req.params.id, ...own(req) }, { status: req.body.status }, { new: true }); if (!t) throw new ApiError(404, 'Ticket not found'); ok(res, t, 'Ticket updated');
}));

export const cmsRouter = Router();
cmsRouter.get('/pages/:slug', asyncHandler(async (req, res) => { const p = await CmsPage.findOne({ slug: req.params.slug, isPublished: true }); if (!p) throw new ApiError(404, 'Page not found'); ok(res, p); }));
cmsRouter.get('/faq', asyncHandler(async (req, res) => ok(res, await CmsPage.find({ type: 'faq', isPublished: true }).sort('createdAt'))));
cmsRouter.get('/policies', asyncHandler(async (req, res) => ok(res, await CmsPage.find({ type: 'policy', isPublished: true }))));
cmsRouter.get('/banners', asyncHandler(async (req, res) => ok(res, await Banner.find({ isActive: true }).sort('position'))));
