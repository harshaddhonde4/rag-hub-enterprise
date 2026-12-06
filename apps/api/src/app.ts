import cors from 'cors';
import express from 'express';
import { authenticate, requireCapability } from './auth.js';
import { config } from './config.js';
import { pool } from './db.js';
import { logger, requestContextMiddleware } from './logger.js';
import { metricsMiddleware, renderPrometheusMetrics } from './metrics.js';
import { buildOpenApiSpec } from './openapi.js';
import { adminRouter } from './routes/admin.js';
import { auditRouter } from './routes/audit.js';
import { authRouter } from './routes/auth.js';
import { departmentsRouter } from './routes/departments.js';
import { developerRouter } from './routes/developer.js';
import { documentsRouter } from './routes/documents.js';
import { platformRouter } from './routes/platform.js';
import { ragRouter } from './routes/rag.js';
import { systemRouter } from './routes/system.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    if (config.nodeEnv === 'production') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || config.webOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(Object.assign(new Error('Origin not allowed by CORS policy'), { status: 403 }));
      }
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(requestContextMiddleware);
  app.use(metricsMiddleware);

  app.get('/api/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok', storage: 'postgresql+pgvector', isolation: 'tenant+department' });
    } catch {
      res.status(503).json({ status: 'unavailable', detail: 'Run db:up, db:migrate, and db:seed.' });
    }
  });

  app.get('/api/openapi.json', (req, res) => {
    const baseUrl = `${req.protocol}://${req.get('host') || `localhost:${config.port}`}/api`;
    res.json(buildOpenApiSpec(baseUrl));
  });

  app.get('/metrics', authenticate, requireCapability('observability:read'), (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.send(renderPrometheusMetrics());
  });

  app.use('/api', authRouter);
  app.use('/api', platformRouter);
  app.use('/api', adminRouter);
  app.use('/api', departmentsRouter);
  app.use('/api', documentsRouter);
  app.use('/api', ragRouter);
  app.use('/api', auditRouter);
  app.use('/api', developerRouter);
  app.use('/api', systemRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(
    (
      error: Error & { status?: number; issues?: { path: (string | number)[]; message: string }[] },
      req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      const validation = error.issues?.[0];
      const status = error.status ?? (validation ? 400 : 500);
      const message = validation
        ? `${validation.path.join('.') || 'Input'}: ${validation.message}`
        : status >= 500 && config.nodeEnv === 'production'
        ? 'Internal server error'
        : error.message || 'Unexpected server error';

      if (status >= 500) {
        logger.error('unhandled_api_error', {
          requestId: req.requestId,
          method: req.method,
          path: req.path,
          error: error.message
        });
      }
      res.status(status).json({ error: message, requestId: req.requestId });
    }
  );

  return app;
}
