import { Router } from 'express';
import * as auditController from '../controllers/audit.controller.js';
import { authenticate } from '../middlewares/auth.js';
import { requireRole } from '../middlewares/rbac.js';

const router = Router();

router.use(authenticate, requireRole('admin'));
router.get('/', auditController.listAuditLogs);

export default router;
