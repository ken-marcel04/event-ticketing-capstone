# Security Checklist

* **Passwords:** Hashed with `crypto.scrypt` and a random per-user salt; compared with `crypto.timingSafeEqual`.
* **Auth Tokens:** Signed with HS256 using `TOKEN_SECRET` from environment variables; verified on every protected route.
* **Ticket QR Codes:** Signed with HMAC-SHA256 using a separate `TICKET_SECRET` (no default in production) and verified in constant time. Payload contains only booking reference and issued-at timestamp—no personal data.
* **Check-in Atomicity:** Performed via a single atomic `UPDATE ... WHERE status = 'paid'` so simultaneous scans admit at most one person.
* **Authorization:** Role guards enforce `organizer`, `attendee`, and `staff` boundaries; ownership checks prevent users from reading or modifying others' bookings or events.
* **Security Headers:** Every response sets `Content-Security-Policy` (no inline scripts), `X-Content-Type-Options: nosniff`, and `Referrer-Policy: no-referrer`.
* **Rate Limiting:** Per-IP rate limiting protects check-in and login endpoints against brute-force attempts.
* **Secrets Hygiene:** `.env` is ignored by Git; only `.env.example` with placeholder values is committed.