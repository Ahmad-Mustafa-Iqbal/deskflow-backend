import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { validate } from '../middlewares/validate.js';
import { loginRateLimiter } from '../middlewares/rateLimiter.js';
import {
  registerTenantSchema,
  loginSchema,
  refreshSchema,
  logoutSchema,
} from '../validators/auth.validator.js';

const router = Router();

router.post('/register', validate(registerTenantSchema), authController.registerTenant);
router.post('/login', validate(loginSchema), loginRateLimiter, authController.login);
router.post('/refresh', validate(refreshSchema), authController.refresh);
router.post('/logout', validate(logoutSchema), authController.logout);

export default router;
