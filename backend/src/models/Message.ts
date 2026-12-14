import { Schema, model, InferSchemaType, Types } from 'mongoose';

/**
 * `clientId` is a UUID made on the phone before sending. If the network drops and the
 * phone retries, the unique index on (sender, clientId) makes the retry return the
 * original message instead of creating a duplicate (idempotent send).
 */
const messageSchema = new Schema(
  {
    conversation: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
    sender: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    clientId: { type: String, required: true },
    type: { type: String, enum: ['text', 'image'], required: true },
    text: { type: String, default: '' },
    image: {
      url: String,
      width: Number,
      height: Number,
    },
    replyTo: {
      messageId: { type: Schema.Types.ObjectId },
      text: String,
      type: { type: String, enum: ['text', 'image'] },
      sender: { type: Schema.Types.ObjectId },
    },
    readAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

messageSchema.index({ sender: 1, clientId: 1 }, { unique: true });
messageSchema.index({ conversation: 1, _id: -1 }); // cursor pagination
messageSchema.index({ conversation: 1, sender: 1, readAt: 1 }); // unread counts

export type Message = InferSchemaType<typeof messageSchema> & { _id: Types.ObjectId };
export const MessageModel = model('Message', messageSchema);

export function toClientMessage(m: Message) {
  return {
    id: m._id.toString(),
    conversationId: m.conversation.toString(),
    senderId: m.sender.toString(),
    clientId: m.clientId,
    type: m.type,
    text: m.text ?? '',
    image: m.image?.url ? { url: m.image.url, width: m.image.width ?? 0, height: m.image.height ?? 0 } : null,
    replyTo: m.replyTo?.messageId
      ? {
          messageId: m.replyTo.messageId.toString(),
          text: m.replyTo.text ?? '',
          type: m.replyTo.type ?? 'text',
          senderId: m.replyTo.sender?.toString() ?? '',
        }
      : null,
    readAt: m.readAt ? m.readAt.toISOString() : null,
    createdAt: (m.createdAt as Date).toISOString(),
  };
}
export type ClientMessage = ReturnType<typeof toClientMessage>;
