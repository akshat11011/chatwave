import { Schema, model, InferSchemaType, HydratedDocument } from 'mongoose';

const AVATAR_COLORS = ['#6366f1', '#ec4899', '#f97316', '#10b981', '#0ea5e9', '#8b5cf6', '#eab308', '#ef4444'];

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    avatarColor: { type: String, default: () => AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)] },
    lastSeen: { type: Date, default: () => new Date() },
  },
  { timestamps: true },
);

export type User = InferSchemaType<typeof userSchema>;
export type UserDoc = HydratedDocument<User>;
export const UserModel = model('User', userSchema);

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  lastSeen: string;
}

export function toPublicUser(u: { _id: unknown; name: string; email: string; avatarColor: string; lastSeen: Date }): PublicUser {
  return {
    id: String(u._id),
    name: u.name,
    email: u.email,
    avatarColor: u.avatarColor,
    lastSeen: u.lastSeen.toISOString(),
  };
}
