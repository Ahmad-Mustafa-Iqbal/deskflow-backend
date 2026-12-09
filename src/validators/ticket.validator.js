import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const createTicketSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(3).max(5000),
  priority: z.enum(['low', 'medium', 'high']).optional().default('medium'),
  assignee: z.string().regex(objectIdRegex, 'Invalid assignee ID').nullable().optional(),
});

export const updateTicketSchema = z
  .object({
    title: z.string().trim().min(3).max(200).optional(),
    description: z.string().trim().min(3).max(5000).optional(),
    priority: z.enum(['low', 'medium', 'high']).optional(),
    status: z.enum(['open', 'in_progress', 'resolved', 'closed']).optional(),
    assignee: z.string().regex(objectIdRegex, 'Invalid assignee ID').nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const listTicketsQuerySchema = z.object({
  status: z.enum(['open', 'in_progress', 'resolved', 'closed']).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  assignee: z.string().regex(objectIdRegex, 'Invalid assignee ID').optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});
