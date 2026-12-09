import mongoose from 'mongoose';
import { getTenantContext } from '../../utils/tenantContext.js';

const QUERY_HOOKS = [
  'find',
  'findOne',
  'findOneAndUpdate',
  'findOneAndDelete',
  'updateOne',
  'updateMany',
  'deleteOne',
  'deleteMany',
  'countDocuments',
];

export function tenantScopePlugin(schema) {
  schema.add({
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
  });

  schema.pre('validate', function () {
    const ctx = getTenantContext();
    if (ctx && !ctx.bypass && ctx.tenantId) {
      this.tenantId = new mongoose.Types.ObjectId(ctx.tenantId);
    } else if (!this.tenantId && (!ctx || !ctx.bypass)) {
      throw new Error('Tenant context is required when creating a tenant-scoped document');
    }
  });

  for (const hook of QUERY_HOOKS) {
    schema.pre(hook, function () {
      const ctx = getTenantContext();
      if (ctx?.bypass) {
        return;
      }
      if (!ctx?.tenantId) {
        throw new Error(`Tenant context is required for ${hook}`);
      }
      this.where({ tenantId: new mongoose.Types.ObjectId(ctx.tenantId) });

      if (hook.includes('Update') || hook.includes('update')) {
        const update = this.getUpdate();
        if (update && typeof update === 'object') {
          delete update.tenantId;
          if (update.$set && typeof update.$set === 'object') {
            delete update.$set.tenantId;
          }
        }
      }
    });
  }

  schema.pre('aggregate', function () {
    const ctx = getTenantContext();
    if (ctx?.bypass) {
      return;
    }
    if (!ctx?.tenantId) {
      throw new Error('Tenant context is required for aggregate');
    }
    this.pipeline().unshift({
      $match: { tenantId: new mongoose.Types.ObjectId(ctx.tenantId) },
    });
  });
}
