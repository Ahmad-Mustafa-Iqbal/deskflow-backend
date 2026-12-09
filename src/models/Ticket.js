import mongoose from 'mongoose';
import { tenantScopePlugin } from './plugins/tenantScope.plugin.js';

export const TICKET_PRIORITIES = ['low', 'medium', 'high'];
export const TICKET_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];

export const VALID_STATUS_TRANSITIONS = {
  open: ['in_progress'],
  in_progress: ['resolved'],
  resolved: ['closed'],
  closed: [],
};

const ticketSchema = new mongoose.Schema(
  {
    ticketNumber: {
      type: Number,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    priority: {
      type: String,
      enum: TICKET_PRIORITIES,
      default: 'medium',
      required: true,
    },
    status: {
      type: String,
      enum: TICKET_STATUSES,
      default: 'open',
      required: true,
    },
    assignee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

ticketSchema.plugin(tenantScopePlugin);

ticketSchema.index({ tenantId: 1, ticketNumber: 1 }, { unique: true });
ticketSchema.index({ tenantId: 1, status: 1, priority: 1 });
ticketSchema.index({ tenantId: 1, createdBy: 1 });
ticketSchema.index({ tenantId: 1, assignee: 1 });

export const Ticket = mongoose.model('Ticket', ticketSchema);
