import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { UserModel, toPublicUser } from '../models/User';
import { parse } from '../middleware/validate';
import { requireAuth, getUserId } from '../middleware/auth';
import { registerSchema, loginSchema } from '../schemas';
import { signToken } from '../utils/jwt';
import { HttpError } from '../utils/HttpError';

export const authRouter = Router();

authRouter.post('/register', async (req, res) => {
  const { name, email, password } = parse(registerSchema, req.body);
  if (await UserModel.exists({ email })) throw new HttpError(409, 'An account with this email already exists');
  const user = await UserModel.create({ name, email, passwordHash: await bcrypt.hash(password, 10) });
  res.status(201).json({ token: signToken(user._id.toString()), user: toPublicUser(user) });
});

authRouter.post('/login', async (req, res) => {
  const { email, password } = parse(loginSchema, req.body);
  const user = await UserModel.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  // Same message for unknown email and wrong password: attackers can't discover accounts.
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new HttpError(401, 'Invalid email or password');
  }
  res.json({ token: signToken(user._id.toString()), user: toPublicUser(user) });
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await UserModel.findById(getUserId(req));
  if (!user) throw new HttpError(404, 'User not found');
  res.json({ user: toPublicUser(user) });
});
