let ioInstance = null;

export function setSocketIO(io) {
  ioInstance = io;
}

export function getSocketIO() {
  return ioInstance;
}

export function emitTicketEventToTenant(tenantId, eventName, ticket, payload) {
  if (!ioInstance) return;

  const tid = String(tenantId);
  const ticketId = String(ticket._id || ticket.id);
  const creatorId = String(ticket.createdBy?._id || ticket.createdBy);

  // Staff (admins and agents) receive all tenant ticket events
  ioInstance.to(`tenant:${tid}:staff`).emit(eventName, payload);

  // Customers only receive events for their own tickets
  ioInstance.to(`tenant:${tid}:user:${creatorId}`).emit(eventName, payload);

  // Also emit to ticket room for anyone actively viewing that ticket (staff + owning customer)
  if (eventName !== 'ticket:created') {
    ioInstance.to(`ticket:${ticketId}`).except(`tenant:${tid}:staff`).except(`tenant:${tid}:user:${creatorId}`).emit(eventName, payload);
  }
}
