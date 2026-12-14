# ChatWave: Real-time Chat App (MERN + React Native)

[![CI](https://github.com/akshat11011/chatwave/actions/workflows/ci.yml/badge.svg)](https://github.com/akshat11011/chatwave/actions/workflows/ci.yml)

A full-stack 1-to-1 messaging app: a **Next.js** web app and a **React Native (Expo)** mobile app, sharing one **Node.js + Express + MongoDB + Socket.io** backend.
Both clients reuse the same tested Redux chat logic. The mobile app focuses on the things that make a chat app feel native: smooth **Reanimated** animations, **swipe-to-reply gestures**, **photo sharing**, **infinite scroll**, live **typing / online / read receipts**, and an **offline outbox** that sends messages when the connection returns.

## Live demo

- **Web app:** coming soon
- **API:** https://chatwave-api-zm9h.onrender.com/api/health
- **Demo Bot** runs inside the live server: install the app, sign up, tap ✏️ New chat and search **bot**
- **Android app (APK):** [install page](https://expo.dev/accounts/akshat11011s-team/projects/chatwave/builds/cf1a631b-7bc4-4c13-a742-1ac92aef0f5f): open it on an Android phone, tap Install, and allow installing from your browser

> Hosted on free tiers (Vercel, Render, MongoDB Atlas). The API sleeps when idle, so the **first request can take about 30–50 seconds**. Uploaded photos are stored on the server's disk, which the free tier resets on restart (production would use S3 or Cloudinary).

## Features

- **Real-time messaging** over WebSockets, delivered to every device the user is logged in on
- **Typing indicator** with animated dots (Reanimated, runs on the UI thread)
- **Online status and "last seen"**, shown only to people you chat with
- **Read receipts**: ✓ sent, ✓✓ read (updates live for the sender)
- **Swipe a message to reply** (Gesture Handler + Reanimated), with a quoted preview
- **Photos** from the camera or gallery (expo-image-picker); shown instantly from the phone while it uploads
- **Infinite scroll**: older messages load as you scroll up (cursor pagination)
- **Offline outbox**: messages you write offline show a 🕓, persist across app restarts, and send in order when you reconnect
- **Optimistic UI**: your message appears instantly, then gets confirmed by the server
- **Idempotent sends**: retries never create duplicates
- Unread badges, day separators, message grouping, dark mode

**Web app (Next.js):** the same chat in the browser: two-pane layout on desktop, one pane on phones, hover a message to reply, Enter to send / Shift+Enter for a new line, send a photo with the 🖼️ button. Logged-out visitors are redirected by a Next.js **Proxy** before the page renders, and the landing page is prerendered static HTML.

## Tech stack

- **Mobile:** React Native 0.88, Expo SDK 58, Expo Router, TypeScript, Redux Toolkit, Reanimated 4, Gesture Handler 3, expo-image, expo-image-picker, expo-sqlite (kv-store), expo-secure-store, NetInfo, socket.io-client
- **Web:** Next.js 16 (App Router, Proxy, Cache Components), React 19, TypeScript, Tailwind CSS 4, Redux Toolkit, socket.io-client
- **Backend:** Node.js, Express 5, MongoDB + Mongoose, Socket.io, JWT, bcrypt, Zod, Multer
- **Testing:** Vitest + Supertest + mongodb-memory-server + real Socket.io clients (backend), Jest + React Native Testing Library (mobile), Vitest + React Testing Library (web)

## Run it locally

You need Node.js 18+, MongoDB, and the **Expo Go** app on your phone (same Wi-Fi as your computer).

```bash
# 1. API
cd backend
npm install
cp .env.example .env
npm run dev                # http://localhost:4100/api/health (also starts the demo bot)

# 2. Web app (another terminal)
cd ../web
npm install
npm run dev                # http://localhost:3000

# 3. Mobile app (another terminal)
cd ../mobile
npm install
npx expo start             # scan the QR code with Expo Go
```

The web app talks to `http://localhost:4100` by default; set `NEXT_PUBLIC_API_URL` to use another server.

**Try it alone:** sign up, tap ✏️ **New chat**, search **"bot"**, and say hi. The bot reads your message (✓✓), types, and replies. Swipe its message to reply, send it a photo, or go offline and send a message.

## Tests

```bash
cd backend && npm test     # 22 tests
cd mobile  && npm test     # 29 tests
cd web     && npm test     # 25 tests
```

- **Backend:** auth, user search, conversation creation under race conditions, cursor pagination (stable while new messages arrive), idempotent sends (including two identical requests at once), replies can't leak messages from other chats, read receipts, upload validation, and real-socket tests for delivery to multiple devices, typing (including spoofing attempts), read events and presence.
- **Mobile:** the chat reducer (optimistic → confirmed without duplicates, unread counts, read receipts never regress), the outbox (persistence, retry rules, photos uploaded once), the send flow end to end through Redux (offline queue, order preserved, failures), list-building helpers, and components.
- **Web:** the send flow through the real Redux store (optimistic → confirmed, offline queue in order, retries reuse the client ID, photos uploaded once), the Proxy's redirect rules, open-redirect protection after login, the composer (Enter vs Shift+Enter, typing events, file validation) and message ticks.

## Project structure

```
backend/src
  models/        User · Conversation (unique pair key) · Message (unique sender+clientId)
  routes/        auth · users · conversations (+ messages, read) · uploads
  socket.ts      auth, per-user rooms, typing, presence
backend/src/demoBot.ts      built-in demo user that reads, types and replies
mobile/src
  app/           Expo Router screens: (auth), index (chats), chat/[id], new-chat, profile
  store/         chatSlice (normalized messages keyed by clientId) · actions (thunks)
  sync/          outbox (persistent send queue) · realtime (socket events)
  components/    MessageBubble · SwipeToReply · TypingDots · Composer · Avatar
web/src
  proxy.ts       redirects before render (logged-out → /login, logged-in → /chats)
  app/           page (landing, static) · (auth)/login · (auth)/register · chats/layout · chats/[id]
  store/         same chatSlice as mobile · actions (send queue, uploads, socket events)
  components/    ChatsShell (list + search) · ChatRoom (bottom-anchored infinite scroll) · Composer
```

See **[HOW_IT_WORKS.md](HOW_IT_WORKS.md)** for the design decisions, explained for interviews.
