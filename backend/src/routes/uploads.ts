import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import multer from 'multer';
import { requireAuth } from '../middleware/auth';
import { env } from '../config/env';
import { HttpError } from '../utils/HttpError';

/**
 * Image uploads are stored on disk in development.
 * In production you would swap this for S3 or Cloudinary (servers like Render wipe local disk).
 * Files get random names: user-supplied names are never used on disk.
 */
const EXT: Record<string, string> = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };

fs.mkdirSync(env.uploadDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: env.uploadDir,
    filename: (_req, file, cb) => cb(null, `${randomUUID()}${EXT[file.mimetype]}`),
  }),
  limits: { fileSize: env.maxUploadBytes, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (EXT[file.mimetype]) cb(null, true);
    else cb(new HttpError(400, 'Only JPEG, PNG, WebP or GIF images are allowed'));
  },
});

export const uploadsRouter = Router();

uploadsRouter.post('/', requireAuth, (req, res, next) => {
  upload.single('image')(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      return next(new HttpError(400, err.code === 'LIMIT_FILE_SIZE' ? 'Image is larger than 5 MB' : err.message));
    }
    if (err) return next(err);
    if (!req.file) return next(new HttpError(400, 'Attach an image in the "image" field'));
    // A relative URL: the app adds its own server address, so links work from any network.
    res.status(201).json({ url: `/uploads/${path.basename(req.file.filename)}` });
  });
});
