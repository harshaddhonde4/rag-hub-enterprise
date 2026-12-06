import { createApp } from './app.js';
import { config } from './config.js';
import { pool } from './db.js';
import { logger } from './logger.js';

const app = createApp();
const server = app.listen(config.port, () => {
  logger.info('server_started', {
    port: config.port,
    nodeEnv: config.nodeEnv,
    rlsRole: config.dbRlsRole || 'default'
  });
});

let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('server_shutting_down', { signal });
  server.close(async () => {
    try {
      await pool.end();
      logger.info('server_shutdown_complete');
      process.exit(0);
    } catch (err) {
      logger.error('server_shutdown_error', { error: (err as Error).message });
      process.exit(1);
    }
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
