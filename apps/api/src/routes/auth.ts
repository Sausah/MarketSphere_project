import { LoginSchema, RefreshTokenSchema, RegisterSchema } from '@marketsphere/shared';
import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { authenticate } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import type { AuthService } from '../services/auth.service.js';

export function createAuthRouter(authService: AuthService): Router {
  const router = Router();

  router.post(
    '/register',
    validateBody(RegisterSchema),
    asyncHandler(async (req, res) => {
      const result = await authService.register(req.body);
      res.status(201).json(result);
    }),
  );

  router.post(
    '/login',
    validateBody(LoginSchema),
    asyncHandler(async (req, res) => {
      const result = await authService.login(req.body);
      res.status(200).json(result);
    }),
  );

  router.post(
    '/refresh',
    validateBody(RefreshTokenSchema),
    asyncHandler(async (req, res) => {
      const result = await authService.refresh(req.body.refreshToken);
      res.status(200).json(result);
    }),
  );

  router.post(
    '/logout',
    validateBody(RefreshTokenSchema),
    asyncHandler(async (req, res) => {
      await authService.logout(req.body.refreshToken);
      res.status(204).send();
    }),
  );

  router.get(
    '/me',
    authenticate,
    asyncHandler(async (req, res) => {
      const user = await authService.getProfile(req.user!.id);
      res.status(200).json({ user });
    }),
  );

  return router;
}
