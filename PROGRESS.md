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
- [ ] Scaffold, deps, navigation (auth + app stacks)
- [ ] Auth screens, SecureStore session
- [ ] Chats list (unread badges, online dots, last message), user search / new chat
- [ ] Chat screen: inverted FlatList, infinite scroll for older messages, day separators
- [ ] Send text + optimistic UI + offline outbox with retry
- [ ] Image messages (camera + gallery) with upload
- [ ] Reanimated: bubble enter animation, typing dots
- [ ] Gesture Handler: swipe-to-reply
- [ ] Typing indicator, online/last seen, read receipts (✓ / ✓✓)
- [ ] Dark mode
- [ ] Tests (jest-expo + RNTL), typecheck, expo-doctor, Android bundle

## Phase 4 — Docs & ship
- [ ] README, HOW_IT_WORKS.md (interview prep)
- [ ] Test on phone with user
- [ ] Commit + push to GitHub (new repo)
- [ ] (Optional, later) push notifications via dev build
