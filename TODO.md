# TODO - Socket.io Chat App

## Plan
1. Create project scaffold (server + client) inside `c:/Users/HP/Desktop/New folder/chat application`.
2. Backend: Node.js + Socket.io server, JWT-less simple auth (username), private + group messaging.
3. Backend: Presence (online/offline) via socket connect/disconnect; broadcast status updates.
4. Backend: Persist chat history in SQLite using Prisma (messages, users, groups if needed).
5. Frontend: Responsive chat UI (private and group chat tabs/panels) with Socket.io client.
6. Integrate client/server endpoints and run instructions.
7. Smoke test: start server, open two browser clients, verify private/group messaging + persistence + presence.

### Progress
- Scaffold and core backend/frontend implemented.
- Next: install deps, set env, run Prisma migrate, start dev servers.


