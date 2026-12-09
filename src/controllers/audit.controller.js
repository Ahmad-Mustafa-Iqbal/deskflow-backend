import * as auditService from '../services/audit.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listAuditLogs = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
  const data = await auditService.listAuditLogs({ page, limit });
  res.status(200).json({ success: true, data });
});
