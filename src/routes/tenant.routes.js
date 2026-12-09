import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import * as tenantController from '../controllers/tenant.controller.js';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { registerTenantSchema } from '../validators/auth.validator.js';

const router = Router();

router.post('/register', validate(registerTenantSchema), authController.registerTenant);
router.get('/me', authenticate, tenantController.getCurrentTenant);

export default router;
