import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { authRouter } from './routes/auth';
import { usersRouter } from './routes/users';
import { conversationsRouter } from './routes/conversations';
import { uploadsRouter } from './routes/uploads';
import { notFound, errorHandler } from './middleware/error';

export function createApp() {
  const app = express();

  // crossOriginResourcePolicy off so the app can load uploaded images.
  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(cors());
  app.use(express.json({ limit: '100kb' }));
  if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

  app.get('/api/health', (_req, res) => res.json({ ok: true, time: Date.now() }));
  app.use('/api/auth', authRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/conversations', conversationsRouter);
  app.use('/api/uploads', uploadsRouter);
  app.use('/uploads', express.static(env.uploadDir, { maxAge: '30d', immutable: true }));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
