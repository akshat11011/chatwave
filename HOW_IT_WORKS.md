# How ChatWave works (interview prep)

## 1. Sending a message: optimistic UI + outbox + idempotency

```
tap Send
  → Redux: message shown instantly with status "sending" 🕓   (optimistic UI)
  → saved to the OUTBOX on the phone (expo-sqlite kv-store)  (survives app restart)
  → flushOutbox(): POST /conversations/:id/messages { clientId, ... }
      ✓ 201 → server copy replaces the optimistic one (same clientId) → ✓
      ✗ no network / 5xx → stays in the outbox, retried on reconnect
      ✗ 4xx (invalid) → marked "failed", tap to retry or remove
```

- **`clientId` (UUID made on the phone) is the key for everything.** The optimistic bubble and the server's copy share it, so the server reply *replaces* the bubble instead of adding a second one (`chatSlice.ts → upsert`).
- **Idempotent API:** the server has a unique index on `(sender, clientId)`. If the network drops *after* the server saved the message, the retry returns the existing message instead of creating a duplicate. Even two identical requests at the same instant are handled: the second hits the unique index and returns the first (see `conversations.test.ts`).
- **Order:** the outbox is sent oldest first and **stops at the first failure**, so message 2 can never arrive before message 1.
- **Photos:** upload first (`POST /api/uploads`), then send the message with the returned URL. The URL is saved in the outbox item, so a retry after a dropped connection **doesn't upload the photo twice**.

**Q: Why not send messages through the socket?** A REST POST gives a clear success/failure status code for the retry logic, is easy to test, and works the same for retries. The socket is used for what it's best at: pushing events to other devices.

## 2. Real-time events (Socket.io)

| Event | When | Who receives it |
|---|---|---|
| `message:new` | after a message is saved | both participants, **all their devices** (room `user:<id>`) |
| `message:read` | someone opens the chat | both participants → sender's ticks turn ✓✓ |
| `typing` | typing starts/stops | the other participant only, and only if the sender is really in that chat |
| `presence` | first device connects / last device disconnects | only people who share a chat with that user |

- Sockets authenticate with the same **JWT** as the API (`io.use` middleware).
- Presence counts **sockets per user**, so closing the app on one device doesn't show you offline if you're still on another.
- **Typing is throttled:** the app sends "typing" once, then "stopped" after 2.5 seconds of no keystrokes, not on every key. The receiver also hides the indicator after 6 seconds in case the "stopped" event is lost.
- **On reconnect** the app reloads the chat list and the open chat, and flushes the outbox, because events may have been missed while disconnected.

## 3. Infinite scroll with cursor pagination

`GET /conversations/:id/messages?before=<oldestMessageId>&limit=30`

- MongoDB ObjectIds increase over time, so `_id < before` means "older than this".
- **Why not page numbers?** With `?page=2`, a new message arriving shifts every page by one, so you'd see a duplicate or miss one. A cursor is stable, and there's a test that sends a message between page loads to prove it.
- The server fetches `limit + 1` rows to know whether there's more (`hasMore`) without a separate count query.
- In the app: an **inverted FlatList** (newest at the bottom), and `onEndReached` (which is the *top* when inverted) loads the next older page.

## 4. Animations (Reanimated 4)

- **Typing dots** (`TypingDots.tsx`): `withRepeat(withSequence(withTiming…))` with a `withDelay` per dot for the wave. Shared values animate on the **UI thread**, so they stay smooth even if JavaScript is busy.
- **New message bubbles** slide in with the layout animation `entering={FadeInDown}`. Only messages that arrive *while the chat is open* animate. Old messages loaded from history don't, which would look chaotic.
- **Reply bar** in the composer fades in and out (`FadeIn` / `FadeOut`).

## 5. Gestures: swipe to reply (Gesture Handler 3)

`SwipeToReply.tsx` uses `usePanGesture` + `GestureDetector`:
- `activeOffsetX: 12`: the gesture only starts after a clear move **to the right**…
- `failOffsetY: [-12, 12]`: …and gives up if the finger moves vertically first, so **scrolling the list still works**.
- `onUpdate` runs as a **worklet** on the UI thread and moves the bubble with resistance (`translationX * 0.6`).
- `onDeactivate`: past the threshold → `scheduleOnRN(onReply)` hops back to the JS thread to set the reply in React state. The bubble then springs back with `withSpring`.
- The reply icon's opacity and scale are **interpolated** from the drag distance.

## 6. State: a normalized Redux store

```ts
threads[conversationId] = { keys: [clientIds newest→oldest], byKey: { [clientId]: Message }, hasMore, loadingOlder }
```
- **Normalized** (`byKey` + ordered `keys`): updating one message (e.g. a read receipt) doesn't copy the whole list, and lookups are O(1).
- `MessageBubble` and chat rows are `React.memo`'d, and list callbacks use `useCallback`. Typing in the composer doesn't re-render the message list.
- **Unread counts** only go up for messages from others in chats that aren't open, and a message delivered twice (socket + API refresh) only counts once.

## 7. Security decisions worth mentioning

- A user can only read or post in conversations they belong to. Others get **404, not 403**, so conversation ids can't be probed.
- **Replies can't leak messages:** you can only quote a message from the same conversation.
- Image messages must reference a file uploaded to **our** server (`/uploads/...`), not any URL, so no tracking pixels or hot-linking.
- Uploads: type allow-list (JPEG/PNG/WebP/GIF), 5 MB limit, **random file names** (the user's filename is never used on disk).
- Presence is only shared with your contacts, and typing can't be spoofed into other chats (tested).
- One conversation per pair is enforced by a **unique key** (`sorted(userA, userB)`), safe even if both people tap "new chat" at the same moment.

## 8. Testing

- **Backend (22):** Supertest against the real Express app with an in-memory MongoDB, plus **real Socket.io clients** connecting to a real server on a random port.
- **Mobile (27):** reducer logic, outbox retry rules with mocked storage and network, and the full send flow through the real Redux store with only I/O mocked.
- I broke the "don't double-count duplicates" check on purpose and confirmed a test failed.

## 9. What I'd add next

- **Push notifications** (Expo Notifications + a development build) for messages while the app is closed
- Group chats (participants array is already there; the unique key would change)
- Message edit/delete, reactions
- Images in cloud storage (S3/Cloudinary) instead of local disk
- End-to-end encryption
