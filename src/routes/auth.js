import { sendJson } from '../http/app.js';
import { requireUser } from '../http/guards.js';

export function registerAuthRoutes(router, { authService, tokenSecret }) {
  router.add('POST', '/api/auth/signup', async (_req, res, { body }) => {
    const result = await authService.signup(body);
    sendJson(res, 201, result);
  });

  router.add('POST', '/api/auth/login', async (_req, res, { body }) => {
    const result = await authService.login(body);
    sendJson(res, 200, result);
  });

  router.add('GET', '/api/auth/me', async (req, res) => {
    const authUser = requireUser(req, tokenSecret);
    const user = await authService.getMe(authUser.id);
    sendJson(res, 200, { user });
  });
}