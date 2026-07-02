const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const app = express();
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

// Presence: username -> socketIds
const presence = new Map(); // username => Set(socketId)

function upsertUserId(username) {
  // Simple approach: deterministic id from username.
  // In a real app use proper auth + UUID.
  return `user:${username.toLowerCase()}`;
}

async function ensureUser(username) {
  const id = upsertUserId(username);
  return prisma.user.upsert({
    where: { id },
    update: {},
    create: { id, username },
  });
}

function getPrivateRoom(userA, userB) {
  const a = userA.toLowerCase();
  const b = userB.toLowerCase();
  return a < b ? `private:${a}:${b}` : `private:${b}:${a}`;
}

io.on('connection', (socket) => {
  // client must emit: 'auth' with { username }
  let username = null;

  socket.on('auth', async ({ username: u }) => {
    if (!u || typeof u !== 'string') return;
    username = u.trim();
    if (!username) return;

    await ensureUser(username);

    if (!presence.has(username)) presence.set(username, new Set());
    presence.get(username).add(socket.id);

    // Join presence room for targeted updates
    socket.join(`presence:${username.toLowerCase()}`);

    // Broadcast to everyone: who is online
    const onlineUsers = Array.from(presence.keys());
    io.emit('presence:update', { onlineUsers });

    socket.emit('auth:ok', { username });
  });

  socket.on('private:join', async ({ withUser }) => {
    if (!username) return;
    const other = (withUser || '').trim();
    if (!other) return;

    await ensureUser(other);
    const room = getPrivateRoom(username, other);
    socket.join(room);

    const messages = await prisma.message.findMany({
      where: {
        groupId: null,
        OR: [
          { senderId: upsertUserId(username), targetUserId: upsertUserId(other) },
          { senderId: upsertUserId(other), targetUserId: upsertUserId(username) },
        ],
      },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });

    socket.emit('private:history', {
      withUser: other,
      messages: messages.map((m) => ({
        id: m.id,
        createdAt: m.createdAt,
        sender: m.senderId === upsertUserId(username) ? username : withUser,
        content: m.content,
      })),
    });
  });

  socket.on('group:join', async ({ groupName }) => {
    if (!username) return;
    const name = (groupName || '').trim();
    if (!name) return;

    // Create group if missing
    const groupId = `group:${name.toLowerCase()}`;
    await prisma.group.upsert({
      where: { id: groupId },
      update: {},
      create: { id: groupId, name },
    });

    socket.join(`group:${groupId}`);

    const messages = await prisma.message.findMany({
      where: { groupId },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });

    socket.emit('group:history', {
      groupName: name,
      messages: messages.map((m) => ({
        id: m.id,
        createdAt: m.createdAt,
        senderId: m.senderId,
        content: m.content,
      })),
    });
  });

  socket.on('private:send', async ({ withUser, content }) => {
    if (!username) return;
    const other = (withUser || '').trim();
    const text = (content || '').toString();
    if (!other || !text.trim()) return;

    await ensureUser(other);

    const room = getPrivateRoom(username, other);

    const senderId = upsertUserId(username);
    const targetUserId = upsertUserId(other);

    const message = await prisma.message.create({
      data: {
        id: `msg:${cryptoRandom()}`,
        senderId,
        targetUserId,
        groupId: null,
        content: text,
      },
    });

    io.to(room).emit('private:new', {
      withUser: other,
      message: {
        id: message.id,
        createdAt: message.createdAt,
        sender: username,
        content: message.content,
      },
    });
  });

  socket.on('group:send', async ({ groupName, content }) => {
    if (!username) return;
    const name = (groupName || '').trim();
    const text = (content || '').toString();
    if (!name || !text.trim()) return;

    const groupId = `group:${name.toLowerCase()}`;
    await prisma.group.upsert({
      where: { id: groupId },
      update: {},
      create: { id: groupId, name },
    });

    const senderId = upsertUserId(username);

    const message = await prisma.message.create({
      data: {
        id: `msg:${cryptoRandom()}`,
        senderId,
        targetUserId: null,
        groupId,
        content: text,
      },
    });

    io.to(`group:${groupId}`).emit('group:new', {
      groupName: name,
      message: {
        id: message.id,
        createdAt: message.createdAt,
        senderId: senderId,
        content: message.content,
      },
    });
  });

  socket.on('disconnect', () => {
    if (!username) return;
    const set = presence.get(username);
    if (set) {
      set.delete(socket.id);
      if (set.size === 0) presence.delete(username);
    }
    const onlineUsers = Array.from(presence.keys());
    io.emit('presence:update', { onlineUsers });
  });
});

function cryptoRandom() {
  // avoid requiring crypto module at top; keep simple.
  const s = Math.random().toString(16).slice(2);
  const t = Date.now().toString(16);
  return `${t}${s}`;
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Chat server listening on http://localhost:${PORT}`);
});

