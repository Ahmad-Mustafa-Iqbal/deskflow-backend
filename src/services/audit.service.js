import { AuditLog } from '../models/AuditLog.js';

export async function listAuditLogs({ page = 1, limit = 20 }) {
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    AuditLog.find().sort({ occurredAt: -1 }).skip(skip).limit(limit),
    AuditLog.countDocuments(),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}
