import { z } from 'zod';
import { HttpError } from '../utils/HttpError';

/** Parse untrusted input with a zod schema; throws a 400 with a readable message on failure. */
export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const message = result.error.issues
      .map((i) => `${i.path.join('.') || 'body'}: ${i.message}`)
      .join('; ');
    throw new HttpError(400, message);
  }
  return result.data;
}
