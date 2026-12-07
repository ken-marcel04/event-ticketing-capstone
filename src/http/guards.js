import { DomainError } from '../domain/errors.js';
import { verifyToken } from '../lib/token.js';

export function requireUser(req, secret) {
  const authHeader = req.headers?.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new DomainError('UNAUTHENTICATED', 'Authentication token is required');
  }

  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token, secret);
  if (!payload || !payload.sub) {
    throw new DomainError('UNAUTHENTICATED', 'Invalid or expired token');
  }

  return {
    id: payload.sub,
    email: payload.email,
    role: payload.role,
    name: payload.name,
  };
}

export function requireRole(user, ...allowedRoles) {
  if (!user || !allowedRoles.includes(user.role)) {
    throw new DomainError('FORBIDDEN', 'You do not have permission to perform this action');
  }
}