import { loadConfig } from './config.js';
import { openDatabase } from './db/connection.js';
import { createSqliteRepository } from './repositories/sqlite.js';
import { createApp } from './http/app.js';
import { registerApiRoutes } from './http/routes.js';
import { createMockPaymentGateway } from './lib/mockPaymentGateway.js';
import { createAuthService } from './services/authService.js';
import { createEventService } from './services/eventService.js';
import { createBookingService } from './services/bookingService.js';
import { createSeatService } from './services/seatService.js';
import { createWaitlistService } from './services/waitlistService.js';
import { startMaintenanceJob } from './jobs/maintenance.js';
import { createCheckinService } from './services/checkinService.js';
import { createRateLimiter } from './lib/rateLimit.js';

const config = loadConfig();
const db = openDatabase(config.dbPath);
const repo = createSqliteRepository(db);
const paymentGateway = createMockPaymentGateway();
const authService = createAuthService(repo, config.tokenSecret);
const eventService = createEventService(repo);
const bookingService = createBookingService(repo, paymentGateway);

const server = createApp({
  publicDir: config.publicDir,
  registerRoutes(router) {
    registerApiRoutes(router, {
      eventService,
      bookingService,
      authService,
      tokenSecret: config.tokenSecret,
    });
  },
});

server.listen(config.port, () => {
  console.log(`Server listening on http://localhost:${config.port}`);
});