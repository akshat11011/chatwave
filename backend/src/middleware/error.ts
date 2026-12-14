import { Request, Response, NextFunction } from 'express';
import { HttpError } from '../utils/HttpError';

export function notFound(_req: Request, res: Response) {
  res.status(404).json({ message: 'Route not found' });
}

// Express recognises error handlers by their 4 arguments, so `_next` must stay.
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    res.status(err.status).json({ message: err.message });
    return;
  }
  // Mongo duplicate key (e.g. email already registered)
  if (typeof err === 'object' && err !== null && (err as { code?: number }).code === 11000) {
    res.status(409).json({ message: 'Already exists' });
    return;
  }
  console.error(err);
  res.status(500).json({ message: 'Something went wrong' });
}
