import * as tenantService from '../services/tenant.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getCurrentTenant = asyncHandler(async (req, res) => {
  const tenant = await tenantService.getTenantById(req.user.tenantId);
  res.status(200).json({ success: true, data: tenant });
});
