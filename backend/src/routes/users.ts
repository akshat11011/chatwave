import { Router } from 'express';
import { UserModel, toPublicUser } from '../models/User';
import { requireAuth, getUserId } from '../middleware/auth';
import { parse } from '../middleware/validate';
import { searchQuery } from '../schemas';
import { isOnline } from '../socket';

export const usersRouter = Router();
usersRouter.use(requireAuth);

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** GET /api/users/search?q=  — find people to start a chat with (by name or email). */
usersRouter.get('/search', async (req, res) => {
  const { q } = parse(searchQuery, req.query);
  const pattern = new RegExp(escapeRegex(q), 'i');
  const users = await UserModel.find({ _id: { $ne: getUserId(req) }, $or: [{ name: pattern }, { email: pattern }] })
    .sort({ name: 1 })
    .limit(20)
    .lean();
  res.json({ items: users.map((u) => ({ ...toPublicUser(u), online: isOnline(String(u._id)) })) });
});
