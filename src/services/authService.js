import { newId } from '../domain/ids.js';
import { DomainError } from '../domain/errors.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { signToken } from '../lib/token.js';

const ALLOWED_ROLES = new Set(['attendee', 'organizer', 'staff']);

function toSafeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

export function createAuthService(repo, tokenSecret) {
  return {
    async signup({ name, email, password, role = 'attendee' } = {}) {
      const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
      const cleanName = typeof name === 'string' && name.trim() ? name.trim() : cleanEmail.split('@')[0];

      if (!cleanEmail || !cleanEmail.includes('@')) {
        throw new DomainError('VALIDATION', 'A valid email address is required');
      }
      if (typeof password !== 'string' || password.length < 8) {
        throw new DomainError('VALIDATION', 'Password must be at least 8 characters');
      }
      if (!ALLOWED_ROLES.has(role)) {
        throw new DomainError('VALIDATION', 'Role must be attendee, organizer, or staff');
      }

      const existing = await repo.getUserByEmail(cleanEmail);
      if (existing) {
        throw new DomainError('EMAIL_TAKEN', 'An account with this email already exists');
      }

      const passwordHash = await hashPassword(password);
      const user = await repo.createUser({
        id: newId(),
        name: cleanName,
        email: cleanEmail,
        role,
        passwordHash,
      });

      const safeUser = toSafeUser(user);
      const token = signToken(
        { sub: safeUser.id, email: safeUser.email, role: safeUser.role, name: safeUser.name },
        tokenSecret
      );

      return { user: safeUser, token };
    },

    async login({ email, password } = {}) {
      const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
      const genericMsg = 'Invalid email or password';

      if (!cleanEmail || typeof password !== 'string') {
        throw new DomainError('INVALID_CREDENTIALS', genericMsg);
      }

      const user = await repo.getUserByEmail(cleanEmail);
      if (!user || !user.passwordHash) {
        throw new DomainError('INVALID_CREDENTIALS', genericMsg);
      }

      const valid = await verifyPassword(password, user.passwordHash);
      if (!valid) {
        throw new DomainError('INVALID_CREDENTIALS', genericMsg);
      }

      const safeUser = toSafeUser(user);
      const token = signToken(
        { sub: safeUser.id, email: safeUser.email, role: safeUser.role, name: safeUser.name },
        tokenSecret
      );

      return { user: safeUser, token };
    },

    async getMe(userId) {
      const user = await repo.getUserById(userId);
      if (!user) {
        throw new DomainError('UNAUTHENTICATED', 'User account not found');
      }
      return toSafeUser(user);
    },
  };
}