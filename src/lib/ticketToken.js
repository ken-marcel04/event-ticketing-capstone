import crypto from 'node:crypto';
import { DomainError } from '../domain/errors.js';

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input) {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

function assertSecret(secret) {
  if (typeof secret !== 'string' || secret.trim().length < 16) {
    throw new DomainError(
      'INTERNAL_ERROR',
      'TICKET_SECRET environment variable must be set (at least 16 characters)'
    );
  }
}

export function signTicketToken({ reference, iat = Math.floor(Date.now() / 1000) }, secret) {
  assertSecret(secret);
  if (typeof reference !== 'string' || reference.trim() === '') {
    throw new DomainError('VALIDATION', 'Booking reference is required');
  }

  // Only booking reference and issued-at time—never personal data
  const payload = JSON.stringify({ ref: reference.trim(), iat });
  const encodedPayload = base64UrlEncode(payload);
  const sig = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  return `${encodedPayload}.${sig}`;
}

export function verifyTicketToken(token, secret) {
  assertSecret(secret);
  if (typeof token !== 'string' || !token.includes('.')) {
    throw new DomainError('INVALID_TICKET', 'Ticket QR code is invalid');
  }

  const parts = token.trim().split('.');
  if (parts.length !== 2) {
    throw new DomainError('INVALID_TICKET', 'Ticket QR code is invalid');
  }

  const [encodedPayload, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new DomainError('INVALID_TICKET', 'Ticket QR code signature is invalid');
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(encodedPayload));
    if (typeof parsed.ref !== 'string' || typeof parsed.iat !== 'number') {
      throw new Error('Malformed payload');
    }
    return { reference: parsed.ref, iat: parsed.iat };
  } catch {
    throw new DomainError('INVALID_TICKET', 'Ticket QR code payload is invalid');
  }
}