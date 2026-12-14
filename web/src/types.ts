export interface User {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  lastSeen: string;
  online?: boolean;
}

export interface Conversation {
  id: string;
  otherUser: User & { online: boolean };
  lastMessage: { text: string; type: 'text' | 'image'; senderId: string; createdAt: string } | null;
  lastMessageAt: string;
  unreadCount: number;
}

export interface ReplyPreview {
  messageId: string;
  text: string;
  type: 'text' | 'image';
  senderId: string;
}

/** 'sending' = in the outbox (offline or uploading); 'failed' = server rejected it. */
export type MessageStatus = 'sending' | 'sent' | 'failed';

export interface Message {
  id: string | null; // null until the server has saved it
  clientId: string; // made on the device; the stable key for UI and de-duplication
  conversationId: string;
  senderId: string;
  type: 'text' | 'image';
  text: string;
  image: { url: string; width: number; height: number } | null;
  replyTo: ReplyPreview | null;
  readAt: string | null;
  createdAt: string;
  status: MessageStatus;
  localUri?: string; // local preview (blob: URL on web), shown while uploading
}

export type ServerMessage = Omit<Message, 'status' | 'localUri' | 'id'> & { id: string };

export interface AuthResponse {
  token: string;
  user: User;
}
