import * as ticketService from '../services/ticket.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const createTicket = asyncHandler(async (req, res) => {
  const ticket = await ticketService.createTicket(req.body, req.user);
  res.status(201).json({ success: true, data: ticket });
});

export const listTickets = asyncHandler(async (req, res) => {
  const { data, cacheHit } = await ticketService.listTickets(req.validatedQuery || {}, req.user);
  res.setHeader('X-Cache', cacheHit ? 'HIT' : 'MISS');
  res.status(200).json({ success: true, data });
});

export const getTicketById = asyncHandler(async (req, res) => {
  const ticket = await ticketService.getTicketById(req.params.id, req.user);
  res.status(200).json({ success: true, data: ticket });
});

export const updateTicket = asyncHandler(async (req, res) => {
  const ticket = await ticketService.updateTicket(req.params.id, req.body, req.user);
  res.status(200).json({ success: true, data: ticket });
});

export const deleteTicket = asyncHandler(async (req, res) => {
  await ticketService.deleteTicket(req.params.id, req.user);
  res.status(200).json({ success: true, message: 'Ticket deleted' });
});

export const getTicketStats = asyncHandler(async (req, res) => {
  const { data, cacheHit } = await ticketService.getTicketStats(req.user);
  res.setHeader('X-Cache', cacheHit ? 'HIT' : 'MISS');
  res.status(200).json({ success: true, data });
});
