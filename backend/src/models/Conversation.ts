import { Schema, model, Types } from 'mongoose';

/**
 * A 1-to-1 chat. `key` is the two user ids sorted and joined, with a unique index,
 * so two people can never end up with two separate conversations
 * (even if both tap "new chat" at the same moment).
 */
const conversationSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    participants: [{ type: Schema.Types.ObjectId, ref: 'User', required: true }],
    lastMessage: {
      text: String,
      type: { type: String, enum: ['text', 'image'] },
      sender: { type: Schema.Types.ObjectId, ref: 'User' },
      createdAt: Date,
    },
    lastMessageAt: { type: Date, default: () => new Date(), index: true },
  },
  { timestamps: true },
);

conversationSchema.index({ participants: 1, lastMessageAt: -1 });

export const ConversationModel = model('Conversation', conversationSchema);

export const conversationKey = (a: string, b: string) => [a, b].sort().join(':');

export function isParticipant(conv: { participants: Types.ObjectId[] }, userId: string) {
  return conv.participants.some((p) => p.toString() === userId);
}
