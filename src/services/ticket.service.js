import { Tenant } from '../models/Tenant.js';
import { Ticket, TICKET_STATUSES, VALID_STATUS_TRANSITIONS } from '../models/Ticket.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { getCache, setCache, invalidateTenantTicketCache } from './cache.service.js';
import { publishTicketEvent } from './eventPublisher.service.js';
import { emitTicketEventToTenant } from '../sockets/emitter.js';

export async function createTicket({ title, description, priority, assignee }, user) {
  if (assignee) {
    const assigneeUser = await User.findById(assignee);
    if (!assigneeUser) {
      throw new AppError(404, 'ASSIGNEE_NOT_FOUND', 'Assignee not found in this tenant');
    }
  }

  const tenant = await Tenant.findByIdAndUpdate(
    user.tenantId,
    { $inc: { ticketSeq: 1 } },
    { new: true }
  );
  if (!tenant) {
    throw new AppError(404, 'TENANT_NOT_FOUND', 'Tenant not found');
  }

  const ticket = await Ticket.create({
    ticketNumber: tenant.ticketSeq,
    title,
    description,
    priority: priority || 'medium',
    status: 'open',
    assignee: assignee || null,
    createdBy: user.userId,
  });

  await invalidateTenantTicketCache(user.tenantId);

  await publishTicketEvent({
    type: 'ticket.created',
    tenantId: user.tenantId,
    ticketId: ticket._id,
    payload: {
      ticketNumber: ticket.ticketNumber,
      title: ticket.title,
      priority: ticket.priority,
      status: ticket.status,
      createdBy: user.userId,
      customerEmail: user.email,
    },
  });

  emitTicketEventToTenant(user.tenantId, 'ticket:created', ticket, { ticket });

  return ticket;
}

export async function listTickets(query, user) {
  const { status, priority, assignee, page = 1, limit = 10 } = query;
  const scopePart = user.role === 'customer' ? `customer:${user.userId}` : 'staff';
  const queryKey = JSON.stringify({ status, priority, assignee, page, limit });
  const cacheKey = `tickets:${user.tenantId}:${scopePart}:${queryKey}`;

  const cached = await getCache(cacheKey);
  if (cached) {
    return { data: cached, cacheHit: true };
  }

  const filter = {};
  if (user.role === 'customer') {
    filter.createdBy = user.userId;
  }
  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (assignee) filter.assignee = assignee;

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Ticket.find(filter)
      .populate('createdBy', 'name email role')
      .populate('assignee', 'name email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Ticket.countDocuments(filter),
  ]);

  const result = {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };

  await setCache(cacheKey, result, 60);
  return { data: result, cacheHit: false };
}

export async function getTicketById(ticketId, user) {
  const ticket = await Ticket.findById(ticketId)
    .populate('createdBy', 'name email role')
    .populate('assignee', 'name email role');

  if (!ticket) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
  }

  if (user.role === 'customer' && String(ticket.createdBy._id) !== user.userId) {
    throw new AppError(403, 'FORBIDDEN', 'You can only view your own tickets');
  }

  return ticket;
}

export async function updateTicket(ticketId, updates, user) {
  const ticket = await Ticket.findById(ticketId);
  if (!ticket) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
  }

  if (user.role === 'customer') {
    if (String(ticket.createdBy) !== user.userId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only update your own tickets');
    }
    if (updates.status !== undefined || updates.assignee !== undefined) {
      throw new AppError(403, 'FORBIDDEN', 'Customers cannot change ticket status or assignee');
    }
  }

  const previousStatus = ticket.status;
  if (updates.status && updates.status !== ticket.status) {
    const allowed = VALID_STATUS_TRANSITIONS[ticket.status] || [];
    if (!allowed.includes(updates.status)) {
      throw new AppError(
        409,
        'INVALID_STATUS_TRANSITION',
        `Cannot transition ticket status from '${ticket.status}' to '${updates.status}'`
      );
    }
    ticket.status = updates.status;
  }

  if (updates.assignee !== undefined) {
    if (updates.assignee !== null) {
      const assigneeUser = await User.findById(updates.assignee);
      if (!assigneeUser) {
        throw new AppError(404, 'ASSIGNEE_NOT_FOUND', 'Assignee not found in this tenant');
      }
    }
    ticket.assignee = updates.assignee;
  }

  if (updates.title !== undefined) ticket.title = updates.title;
  if (updates.description !== undefined) ticket.description = updates.description;
  if (updates.priority !== undefined) ticket.priority = updates.priority;

  await ticket.save();
  await invalidateTenantTicketCache(user.tenantId);

  if (ticket.status !== previousStatus) {
    const creator = await User.findById(ticket.createdBy);
    await publishTicketEvent({
      type: 'ticket.status_changed',
      tenantId: user.tenantId,
      ticketId: ticket._id,
      payload: {
        ticketNumber: ticket.ticketNumber,
        fromStatus: previousStatus,
        toStatus: ticket.status,
        changedBy: user.userId,
        customerEmail: creator?.email || null,
      },
    });
  }

  emitTicketEventToTenant(user.tenantId, 'ticket:updated', ticket, { ticket });

  return ticket;
}

export async function deleteTicket(ticketId, user) {
  const ticket = await Ticket.findByIdAndDelete(ticketId);
  if (!ticket) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
  }
  await invalidateTenantTicketCache(user.tenantId);
  return ticket;
}

export async function getTicketStats(user) {
  const scopePart = user.role === 'customer' ? `customer:${user.userId}` : 'staff';
  const cacheKey = `stats:${user.tenantId}:${scopePart}`;

  const cached = await getCache(cacheKey);
  if (cached) {
    return { data: cached, cacheHit: true };
  }

  const matchStage = {};
  if (user.role === 'customer') {
    matchStage.createdBy = ticketObjectId(user.userId);
  }

  const pipeline = [];
  if (Object.keys(matchStage).length > 0) {
    pipeline.push({ $match: matchStage });
  }
  pipeline.push({
    $group: {
      _id: '$status',
      count: { $sum: 1 },
    },
  });

  const rows = await Ticket.aggregate(pipeline);
  const counts = Object.fromEntries(TICKET_STATUSES.map((s) => [s, 0]));
  let total = 0;
  for (const row of rows) {
    counts[row._id] = row.count;
    total += row.count;
  }

  const stats = { ...counts, total };
  await setCache(cacheKey, stats, 60);
  return { data: stats, cacheHit: false };
}

import mongoose from 'mongoose';
function ticketObjectId(id) {
  return new mongoose.Types.ObjectId(id);
}
