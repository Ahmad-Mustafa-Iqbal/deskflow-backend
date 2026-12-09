import { Router } from 'express';
import * as ticketController from '../controllers/ticket.controller.js';
import * as commentController from '../controllers/comment.controller.js';
import { authenticate } from '../middlewares/auth.js';
import { requireRole } from '../middlewares/rbac.js';
import { validate } from '../middlewares/validate.js';
import {
  createTicketSchema,
  updateTicketSchema,
  listTicketsQuerySchema,
} from '../validators/ticket.validator.js';
import { createCommentSchema } from '../validators/comment.validator.js';

const router = Router();

router.use(authenticate);

router.get('/', validate(listTicketsQuerySchema, 'query'), ticketController.listTickets);
router.post('/', validate(createTicketSchema), ticketController.createTicket);
router.get('/:id', ticketController.getTicketById);
router.patch('/:id', validate(updateTicketSchema), ticketController.updateTicket);
router.delete('/:id', requireRole('admin'), ticketController.deleteTicket);

router.get('/:id/comments', commentController.listComments);
router.post('/:id/comments', validate(createCommentSchema), commentController.addComment);

export default router;
