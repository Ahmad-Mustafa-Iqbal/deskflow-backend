import { Tenant } from '../models/Tenant.js';
import { AppError } from '../utils/AppError.js';

export async function getTenantById(tenantId) {
  const tenant = await Tenant.findById(tenantId);
  if (!tenant) {
    throw new AppError(404, 'TENANT_NOT_FOUND', 'Tenant not found');
  }
  return tenant;
}
