import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

export function loadConfig(env = process.env) {
  const rawPort = env.PORT ?? '3000';
  const port = Number.parseInt(rawPort, 10);

  return {
    port: Number.isInteger(port) && port >= 0 ? port : 3000,
    publicDir: path.resolve(rootDir, 'public'),
    dbPath: env.DB_PATH || path.resolve(rootDir, 'data', 'ticketing.sqlite'),
    tokenSecret: env.TOKEN_SECRET || 'dev-only-secret-change-in-production',
  };
}