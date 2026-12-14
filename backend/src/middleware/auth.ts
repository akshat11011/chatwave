import { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../utils/jwt';
import { HttpError } from '../utils/HttpError';

// Adds `req.userId` to Express's Request type.
declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

/** Reads "Authorization: Bearer <token>" and attaches the user id to the request. */
export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    throw new HttpError(401, 'Missing auth token');
  }
  try {
    req.userId = verifyToken(header.slice(7)).sub;
    next();
  } catch {
    throw new HttpError(401, 'Invalid or expired token');
  }
}

/** Use inside routes protected by requireAuth. */
export function getUserId(req: Request): string {
  if (!req.userId) throw new HttpError(401, 'Not authenticated');
  return req.userId;
}
