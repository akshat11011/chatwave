import { z } from 'zod';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(60),
  email: z.email().max(120),
  password: z.string().min(6).max(100),
});

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

export const searchQuery = z.object({ q: z.string().trim().min(1).max(60) });

export const openConversationSchema = z.object({ userId: objectId });

export const messagesQuery = z.object({
  before: objectId.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(30),
});

export const sendMessageSchema = z
  .object({
    clientId: z.uuid(),
    type: z.enum(['text', 'image']),
    text: z.string().max(4000).default(''),
    image: z
      .object({
        url: z.string().regex(/^\/uploads\/[\w.-]+$/, 'Upload the image first'),
        width: z.number().int().nonnegative().max(20000),
        height: z.number().int().nonnegative().max(20000),
      })
      .optional(),
    replyToId: objectId.optional(),
  })
  .refine((m) => (m.type === 'text' ? m.text.trim().length > 0 : Boolean(m.image)), {
    message: 'A text message needs text and an image message needs an image',
  });

export { objectId };
