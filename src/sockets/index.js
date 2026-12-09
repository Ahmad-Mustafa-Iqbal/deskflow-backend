import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Ticket } from '../models/Ticket.js';
import { runWithTenant } from '../utils/tenantContext.js';
import { logger } from '../utils/logger.js';
import { setSocketIO } from './emitter.js';

// Map<tenantId, Map<userId, { userId, name, email, socketIds: Set<string> }>>
const onlineAgentsByTenant = new Map();

function getOnlineAgents(tenantId) {
  const tenantMap = onlineAgentsByTenant.get(String(tenantId));
  if (!tenantMap) return [];
  return Array.from(tenantMap.values()).map(({ userId, name, email }) => ({
    userId,
    name,
    email,
  }));
}

function addOnlineAgent(tenantId, user, socketId) {
  const tid = String(tenantId);
  if (!onlineAgentsByTenant.has(tid)) {
    onlineAgentsByTenant.set(tid, new Map());
  }
  const tenantMap = onlineAgentsByTenant.get(tid);
  if (!tenantMap.has(user.userId)) {
    tenantMap.set(user.userId, {
      userId: user.userId,
      name: user.name,
      email: user.email,
      socketIds: new Set(),
    });
  }
  tenantMap.get(user.userId).socketIds.add(socketId);
}

function removeOnlineAgent(tenantId, userId, socketId) {
  const tid = String(tenantId);
  const tenantMap = onlineAgentsByTenant.get(tid);
  if (!tenantMap) return;
  const entry = tenantMap.get(userId);
  if (!entry) return;
  entry.socketIds.delete(socketId);
  if (entry.socketIds.size === 0) {
    tenantMap.delete(userId);
  }
  if (tenantMap.size === 0) {
    onlineAgentsByTenant.delete(tid);
  }
}

async function canAccessTicket(ticketId, user) {
  return runWithTenant(user.tenantId, async () => {
    const ticket = await Ticket.findById(ticketId);
    if (!ticket) return null;
    if (user.role === 'customer' && String(ticket.createdBy) !== user.userId) {
      return null;
    }
    return ticket;
  });
}

async function fetchSnapshot(user, openTicketIds = []) {
  return runWithTenant(user.tenantId, async () => {
    const filter = user.role === 'customer' ? { createdBy: user.userId } : {};
    const tickets = await Ticket.find(filter).sort({ createdAt: -1 }).limit(20);
    const openTickets = [];
    for (const id of openTicketIds) {
      const t = await Ticket.findOne({ _id: id, ...filter });
      if (t) openTickets.push(t);
    }
    return {
      tickets,
      openTickets,
      onlineAgents: getOnlineAgents(user.tenantId),
    };
  });
}

export function initSocketIO(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
  });

  setSocketIO(io);

  io.use((socket, next) => {
    const authToken =
      socket.handshake.auth?.token ||
      (socket.handshake.headers?.authorization?.startsWith('Bearer ')
        ? socket.handshake.headers.authorization.slice(7).trim()
        : null);

    if (!authToken) {
      return next(new Error('Authentication error: missing token'));
    }

    try {
      const decoded = jwt.verify(authToken, env.jwtAccessSecret);
      if (!decoded.userId || !decoded.tenantId || !decoded.role) {
        return next(new Error('Authentication error: invalid token payload'));
      }
      socket.user = {
        userId: String(decoded.userId),
        tenantId: String(decoded.tenantId),
        role: decoded.role,
        email: decoded.email,
        name: decoded.name,
      };
      return next();
    } catch {
      return next(new Error('Authentication error: invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    const { user } = socket;
    const tenantRoom = `tenant:${user.tenantId}`;
    const userRoom = `tenant:${user.tenantId}:user:${user.userId}`;
    const staffRoom = `tenant:${user.tenantId}:staff`;

    socket.join(tenantRoom);
    socket.join(userRoom);
    if (user.role === 'admin' || user.role === 'agent') {
      socket.join(staffRoom);
    }

    if (user.role === 'agent') {
      addOnlineAgent(user.tenantId, user, socket.id);
      io.to(tenantRoom).emit('agents:online', {
        tenantId: user.tenantId,
        agents: getOnlineAgents(user.tenantId),
      });
    } else {
      socket.emit('agents:online', {
        tenantId: user.tenantId,
        agents: getOnlineAgents(user.tenantId),
      });
    }

    logger.info('Socket connected', {
      socketId: socket.id,
      tenantId: user.tenantId,
      userId: user.userId,
      role: user.role,
    });

    socket.on('ticket:open', async ({ ticketId } = {}, ack) => {
      try {
        const ticket = await canAccessTicket(ticketId, user);
        if (!ticket) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Ticket not found or forbidden' });
          return;
        }
        socket.join(`ticket:${ticketId}`);
        if (typeof ack === 'function') ack({ ok: true, ticket });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: err.message });
      }
    });

    socket.on('ticket:leave', ({ ticketId } = {}) => {
      if (ticketId) {
        socket.leave(`ticket:${ticketId}`);
      }
    });

    socket.on('ticket:typing', ({ ticketId, isTyping = true } = {}) => {
      if (!ticketId) return;
      socket.to(`ticket:${ticketId}`).emit('ticket:typing', {
        ticketId,
        userId: user.userId,
        name: user.name,
        role: user.role,
        isTyping: Boolean(isTyping),
      });
    });

    // Rejoin rooms and return a fresh snapshot after reconnect/restart
    socket.on('rooms:rejoin', async ({ openTicketIds = [] } = {}, ack) => {
      try {
        socket.join(tenantRoom);
        socket.join(userRoom);
        if (user.role === 'admin' || user.role === 'agent') {
          socket.join(staffRoom);
        }

        const rejoinedTickets = [];
        for (const ticketId of openTicketIds) {
          const ticket = await canAccessTicket(ticketId, user);
          if (ticket) {
            socket.join(`ticket:${ticketId}`);
            rejoinedTickets.push(ticketId);
          }
        }

        const snapshot = await fetchSnapshot(user, rejoinedTickets);
        if (typeof ack === 'function') {
          ack({ ok: true, rejoinedTickets, ...snapshot });
        }
      } catch (err) {
        if (typeof ack === 'function') {
          ack({ ok: false, error: err.message });
        }
      }
    });

    socket.on('disconnect', () => {
      if (user.role === 'agent') {
        removeOnlineAgent(user.tenantId, user.userId, socket.id);
        io.to(tenantRoom).emit('agents:online', {
          tenantId: user.tenantId,
          agents: getOnlineAgents(user.tenantId),
        });
      }
      logger.info('Socket disconnected', {
        socketId: socket.id,
        tenantId: user.tenantId,
        userId: user.userId,
      });
    });
  });

  return io;
}
