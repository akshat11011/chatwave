# ChatWave (Project 2) — Build Progress

> To resume: tell Claude "resume where you left". Claude reads this file and continues from the first unchecked step.
> Project 1 (finance tracker) progress lives in `../finance-tracker/PROGRESS.md`.

Goal: show skills Project 1 doesn't: Reanimated, Gesture Handler, camera/gallery, infinite scroll, deeper WebSockets (typing, presence, read receipts), offline outbox, tests.

## Phase 1 — Setup
- [x] Folder + PROGRESS.md
- [x] git init, .gitignore

## Phase 2 — Backend (Express 5 + MongoDB + Socket.io, TypeScript)
- [x] Config, models (User, Conversation, Message)
- [x] Auth (register, login, me)
- [x] User search, conversations (get-or-create 1:1, list with unread count)
- [x] Messages: cursor pagination, idempotent send (clientId), replies, read receipts
- [x] Image upload (multer, size/type limits)
- [x] Socket.io: auth, rooms, message:new, typing, presence, message:read
- [x] Tests (Vitest + Supertest + mongodb-memory-server + real socket clients): 22 passing

## Phase 3 — Mobile (Expo SDK 58 + Expo Router + Redux Toolkit)
- [x] Scaffold, deps, navigation (auth + app stacks)
- [x] Auth screens, SecureStore session
- [x] Chats list (unread badges, online dots, last message), user search / new chat
- [x] Chat screen: inverted FlatList, infinite scroll for older messages, day separators
- [x] Send text + optimistic UI + offline outbox with retry
- [x] Image messages (camera + gallery) with upload
- [x] Reanimated: bubble enter animation, typing dots
- [x] Gesture Handler: swipe-to-reply
- [x] Typing indicator, online/last seen, read receipts (✓ / ✓✓)
- [x] Dark mode
- [x] Tests (jest-expo + RNTL): 27 passing; typecheck, expo-doctor 20/20, Android bundle OK

## Phase 4 — Docs & ship
- [x] README, HOW_IT_WORKS.md (interview prep)
- [x] Demo bot (`npm run bot`) so one phone can test every real-time feature; verified end to end
- [x] Test on phone with user (keyboard + photo upload fixed for SDK 58 edge-to-edge / expo/fetch)
- [x] Commit + push to GitHub: https://github.com/akshat11011/chatwave
- [ ] (Optional, later) push notifications via dev build

## Phase 5 — Web app (MERN), added for MERN Stack roles
- [x] Next.js 16 web client in `web/` (App Router, Proxy, Cache Components, Tailwind 4, Redux Toolkit, Socket.io), reusing mobile chatSlice
- [x] Tests: 25 (Vitest + RTL); typecheck, lint, production build; full browser E2E run in Edge against local API + bot
- [ ] Deploy web to Vercel (root dir `web`, NEXT_PUBLIC_API_URL) — user
- [x] GitHub Actions CI for both repos (6 jobs green: backend, web, mobile × 2)
- [ ] MERN CV in Oolka/CV/MERN
