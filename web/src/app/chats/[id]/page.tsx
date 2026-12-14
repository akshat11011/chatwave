import { ChatRoom } from '@/components/ChatRoom';

/** The chat id comes from the URL; ChatRoom reads it with useParams (inside the layout's Suspense). */
export default function ChatPage() {
  return <ChatRoom />;
}
