import { AsyncLocalStorage } from 'node:async_hooks';

const tenantStorage = new AsyncLocalStorage();

export function runWithTenant(tenantId, fn) {
  return tenantStorage.run({ tenantId: String(tenantId), bypass: false }, fn);
}

export function runWithoutTenant(fn) {
  return tenantStorage.run({ tenantId: null, bypass: true }, fn);
}

export function getTenantContext() {
  return tenantStorage.getStore();
}

export function getTenantId() {
  return tenantStorage.getStore()?.tenantId || null;
}
