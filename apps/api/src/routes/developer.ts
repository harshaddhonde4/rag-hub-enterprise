import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireCapability } from '../auth.js';
import { config } from '../config.js';
import { audit, inTenantTransaction } from '../db.js';
import { assertSafeWebhookUrl, rateLimit } from '../security.js';
import { deliverWebhookRequest } from '../services/documents.js';

export const developerRouter = Router();

developerRouter.get('/developer/keys', authenticate, requireCapability('developer:read'), async (req, res, next) => {
  try {
    const keys = await inTenantTransaction(req.session!, async client =>
      (
        await client.query(
          `SELECT id, name, key_prefix AS "keyPrefix", scopes, created_at AS "createdAt",
                  last_used_at AS "lastUsedAt", expires_at AS "expiresAt", revoked
           FROM api_keys
           WHERE tenant_id = $1
           ORDER BY created_at DESC`,
          [req.session!.tenantId]
        )
      ).rows
    );
    res.json(keys);
  } catch (error) {
    next(error);
  }
});

developerRouter.post(
  '/developer/keys',
  authenticate,
  requireCapability('developer:write'),
  rateLimit('create-key', 10, 60_000),
  async (req, res, next) => {
    try {
      const body = z
        .object({
          name: z.string().min(2).max(80),
          scopes: z
            .array(z.enum(['rag:query', 'documents:read', 'documents:write', 'departments:read']))
            .min(1)
            .max(10)
            .default(['rag:query', 'documents:read']),
          expiresInDays: z.number().int().min(1).max(365).optional()
        })
        .parse(req.body);

      const rawSecret = `rh_live_${crypto.randomBytes(24).toString('base64url')}`;
      const keyPrefix = `${rawSecret.slice(0, 11)}••••••••${rawSecret.slice(-4)}`;
      const keyHash = crypto.createHash('sha256').update(rawSecret).digest('hex');
      const expiresAt = body.expiresInDays ? new Date(Date.now() + body.expiresInDays * 86_400_000).toISOString() : null;

      const created = await inTenantTransaction(req.session!, async client => {
        const result = await client.query(
          `INSERT INTO api_keys (tenant_id, created_by, name, key_prefix, key_hash, scopes, expires_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING id, name, key_prefix AS "keyPrefix", scopes, created_at AS "createdAt", expires_at AS "expiresAt"`,
          [req.session!.tenantId, req.session!.userId, body.name.trim(), keyPrefix, keyHash, body.scopes, expiresAt]
        );
        await audit(client, req.session!, 'developer.api_key_created', 'api_key', result.rows[0].id, {
          name: body.name.trim(),
          scopes: body.scopes
        });
        return result.rows[0];
      });

      res.status(201).json({ ...created, keySecret: rawSecret });
    } catch (error) {
      next(error);
    }
  }
);

developerRouter.delete('/developer/keys/:keyId', authenticate, requireCapability('developer:write'), async (req, res, next) => {
  try {
    const keyId = z.string().uuid().parse(req.params.keyId);
    await inTenantTransaction(req.session!, async client => {
      const updated = await client.query('UPDATE api_keys SET revoked = true WHERE id = $1 AND tenant_id = $2 RETURNING id', [
        keyId,
        req.session!.tenantId
      ]);
      if (!updated.rowCount) throw Object.assign(new Error('API key not found.'), { status: 404 });
      await audit(client, req.session!, 'developer.api_key_revoked', 'api_key', keyId);
    });
    res.json({ success: true, message: 'API key revoked immediately.' });
  } catch (error) {
    next(error);
  }
});

developerRouter.get('/developer/webhooks', authenticate, requireCapability('developer:read'), async (req, res, next) => {
  try {
    const webhooks = await inTenantTransaction(req.session!, async client =>
      (
        await client.query(
          `SELECT id, name, url, events, active, created_at AS "createdAt",
                  last_triggered_at AS "lastTriggeredAt", last_status_code AS "lastStatusCode"
           FROM webhooks
           WHERE tenant_id = $1
           ORDER BY created_at DESC`,
          [req.session!.tenantId]
        )
      ).rows
    );
    res.json(webhooks);
  } catch (error) {
    next(error);
  }
});

developerRouter.post(
  '/developer/webhooks',
  authenticate,
  requireCapability('developer:write'),
  rateLimit('create-webhook', 10, 60_000),
  async (req, res, next) => {
    try {
      const body = z
        .object({
          name: z.string().min(2).max(80),
          url: z.string().url(),
          events: z.array(z.string().min(2).max(80)).min(1)
        })
        .parse(req.body);

      await assertSafeWebhookUrl(body.url, {
        allowLocalHttp: config.webhookAllowLocalHttp,
        resolveDns: true
      });

      const secret = `whsec_${crypto.randomBytes(24).toString('hex')}`;
      const webhook = await inTenantTransaction(req.session!, async client => {
        const result = await client.query(
          `INSERT INTO webhooks (tenant_id, created_by, name, url, events, secret)
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING id, name, url, events, active, created_at AS "createdAt"`,
          [req.session!.tenantId, req.session!.userId, body.name.trim(), body.url, body.events, secret]
        );
        await audit(client, req.session!, 'developer.webhook_created', 'webhook', result.rows[0].id, {
          name: body.name.trim(),
          url: body.url
        });
        return { ...result.rows[0], secretPrefix: `${secret.slice(0, 10)}••••` };
      });
      res.status(201).json(webhook);
    } catch (error) {
      next(error);
    }
  }
);

developerRouter.delete('/developer/webhooks/:webhookId', authenticate, requireCapability('developer:write'), async (req, res, next) => {
  try {
    const webhookId = z.string().uuid().parse(req.params.webhookId);
    await inTenantTransaction(req.session!, async client => {
      const deleted = await client.query('DELETE FROM webhooks WHERE id = $1 AND tenant_id = $2 RETURNING id', [
        webhookId,
        req.session!.tenantId
      ]);
      if (!deleted.rowCount) throw Object.assign(new Error('Webhook not found.'), { status: 404 });
      await audit(client, req.session!, 'developer.webhook_deleted', 'webhook', webhookId);
    });
    res.json({ success: true, message: 'Webhook removed.' });
  } catch (error) {
    next(error);
  }
});

developerRouter.post(
  '/developer/webhooks/:webhookId/test',
  authenticate,
  requireCapability('developer:write'),
  rateLimit('test-webhook', 20, 60_000),
  async (req, res, next) => {
    try {
      const webhookId = z.string().uuid().parse(req.params.webhookId);
      const webhook = await inTenantTransaction(req.session!, async client => {
        const row = await client.query<{ id: string; name: string; url: string; secret: string }>(
          'SELECT id, name, url, secret FROM webhooks WHERE id = $1 AND tenant_id = $2',
          [webhookId, req.session!.tenantId]
        );
        if (!row.rowCount) throw Object.assign(new Error('Webhook not found.'), { status: 404 });
        return row.rows[0];
      });

      const delivery = await deliverWebhookRequest(webhook, 'webhook.ping', {
        webhookId: webhook.id,
        webhookName: webhook.name,
        tenantId: req.session!.tenantId
      });

      await inTenantTransaction(req.session!, async client => {
        await client.query('UPDATE webhooks SET last_triggered_at = now(), last_status_code = $1 WHERE id = $2 AND tenant_id = $3', [
          delivery.statusCode,
          webhookId,
          req.session!.tenantId
        ]);
        await audit(client, req.session!, 'developer.webhook_test_dispatched', 'webhook', webhookId, {
          statusCode: delivery.statusCode,
          ok: delivery.ok,
          latencyMs: delivery.latencyMs
        });
      });

      res.json({
        success: delivery.ok,
        statusCode: delivery.statusCode,
        latencyMs: delivery.latencyMs,
        message: delivery.ok
          ? `HMAC-SHA256 signed ping delivered (${delivery.statusCode} in ${delivery.latencyMs}ms).`
          : `Webhook endpoint returned HTTP ${delivery.statusCode}${delivery.error ? `: ${delivery.error}` : ''}.`
      });
    } catch (error) {
      next(error);
    }
  }
);
