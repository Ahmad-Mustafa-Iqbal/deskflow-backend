import { Comment } from '../models/Comment.js';
import { Ticket } from '../models/Ticket.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { publishTicketEvent } from './eventPublisher.service.js';
import { emitTicketEventToTenant } from '../sockets/emitter.js';

async function getAuthorizedTicket(ticketId, user) {
  const ticket = await Ticket.findById(ticketId);
  if (!ticket) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found');
  }
  if (user.role === 'customer' && String(ticket.createdBy) !== user.userId) {
    throw new AppError(403, 'FORBIDDEN', 'You can only access comments on your own tickets');
  }
  return ticket;
}

export async function listComments(ticketId, user) {
  await getAuthorizedTicket(ticketId, user);
  return Comment.find({ ticketId }).populate('authorId', 'name email role').sort({ createdAt: 1 });
}

export async function addComment(ticketId, { body }, user) {
  const ticket = await getAuthorizedTicket(ticketId, user);
  const comment = await Comment.create({
    ticketId: ticket._id,
    authorId: user.userId,
    body,
  });

  const populated = await Comment.findById(comment._id).populate('authorId', 'name email role');
  const creator = await User.findById(ticket.createdBy);

  await publishTicketEvent({
    type: 'comment.added',
    tenantId: user.tenantId,
    ticketId: ticket._id,
    payload: {
      commentId: comment._id,
      ticketNumber: ticket.ticketNumber,
      authorId: user.userId,
      body: comment.body,
      customerEmail: creator?.email || null,
    },
  });

  emitTicketEventToTenant(user.tenantId, 'comment:added', ticket, {
    ticketId: String(ticket._id),
    comment: populated,
  });

  return populated;
}
