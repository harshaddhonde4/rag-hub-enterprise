import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';

export type Role = 'tenant_admin' | 'department_admin' | 'member' | 'auditor';

export type Capability =
  | 'rag:query'
  | 'documents:read'
  | 'documents:write'
  | 'documents:delete'
  | 'documents:analyze'
  | 'departments:request'
  | 'audit:read'
  | 'audit:verify'
  | 'audit:export'
  | 'developer:read'
  | 'developer:write'
  | 'observability:read'
  | 'admin:users'
  | 'admin:departments';

export const RBAC_CAPABILITY_MATRIX: Record<Role, ReadonlySet<Capability>> = {
  tenant_admin: new Set<Capability>([
    'rag:query',
    'documents:read',
    'documents:write',
    'documents:delete',
    'documents:analyze',
    'departments:request',
    'audit:read',
    'audit:verify',
    'audit:export',
    'developer:read',
    'developer:write',
    'observability:read',
    'admin:users',
    'admin:departments'
  ]),
  department_admin: new Set<Capability>([
    'rag:query',
    'documents:read',
    'documents:write',
    'documents:delete',
    'documents:analyze',
    'departments:request'
  ]),
  member: new Set<Capability>([
    'rag:query',
    'documents:read',
    'documents:analyze',
    'departments:request'
  ]),
  auditor: new Set<Capability>([
    'documents:read',
    'audit:read',
    'audit:verify',
    'audit:export',
    'observability:read'
  ])
};

export function hasRoleCapability(role: Role, capability: Capability): boolean {
  return RBAC_CAPABILITY_MATRIX[role]?.has(capability) ?? false;
}

type RateWindow = { count: number; resetAt: number };
const rateWindows = new Map<string, RateWindow>();
const MAX_RATE_WINDOWS = 10_000;

const pruneTimer = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateWindows.entries()) {
    if (entry.resetAt <= now) rateWindows.delete(key);
  }
}, 60_000);
pruneTimer.unref();

export function clearRateLimitStore() {
  rateWindows.clear();
}

export function rateLimit(namespace: string, limit: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${namespace}:${req.ip || 'unknown'}`;
    const now = Date.now();
    if (rateWindows.size >= MAX_RATE_WINDOWS) {
      for (const [k, v] of rateWindows.entries()) {
        if (v.resetAt <= now) rateWindows.delete(k);
      }
      if (rateWindows.size >= MAX_RATE_WINDOWS) {
        const firstKey = rateWindows.keys().next().value;
        if (firstKey) rateWindows.delete(firstKey);
      }
    }

    const current = rateWindows.get(key);
    const entry = !current || current.resetAt <= now ? { count: 0, resetAt: now + windowMs } : current;
    entry.count += 1;
    rateWindows.set(key, entry);

    res.setHeader('RateLimit-Limit', limit);
    res.setHeader('RateLimit-Remaining', Math.max(0, limit - entry.count));
    res.setHeader('RateLimit-Reset', Math.ceil(entry.resetAt / 1000));

    if (entry.count > limit) {
      return res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
    }
    next();
  };
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(normalized.slice(7));
  }
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(normalized)) {
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // fc00::/7 ULA
    if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
      return true; // fe80::/10 link-local
    }
    return false;
  }
  return true;
}

export async function assertSafeWebhookUrl(
  rawUrl: string,
  options: { allowLocalHttp?: boolean; resolveDns?: boolean } = {}
): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw Object.assign(new Error('Invalid webhook URL.'), { status: 400 });
  }

  const host = parsed.hostname.toLowerCase();
  const isLocalhost = host === 'localhost' || host === '127.0.0.1' || host === '::1';

  if (parsed.protocol !== 'https:') {
    if (!(options.allowLocalHttp && parsed.protocol === 'http:' && isLocalhost)) {
      throw Object.assign(new Error('Webhook URL must use HTTPS.'), { status: 400 });
    }
  }

  if (parsed.username || parsed.password) {
    throw Object.assign(new Error('Webhook URL must not contain embedded credentials.'), { status: 400 });
  }

  if (!options.allowLocalHttp && (isLocalhost || host.endsWith('.local') || host.endsWith('.internal') || host === 'metadata.google.internal')) {
    throw Object.assign(new Error('Webhook URL cannot target internal or loopback addresses.'), { status: 400 });
  }

  if (!options.allowLocalHttp && net.isIP(host) && isPrivateOrReservedIp(host)) {
    throw Object.assign(new Error('Webhook URL cannot target private or link-local IP ranges.'), { status: 400 });
  }

  if (options.resolveDns && !options.allowLocalHttp && !net.isIP(host)) {
    const records = await dns.lookup(host, { all: true }).catch(() => []);
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        throw Object.assign(new Error('Webhook hostname resolved to a private or reserved network address.'), { status: 400 });
      }
    }
  }

  return parsed;
}

export function signWebhookPayload(secret: string, timestampSec: number, payloadJson: string): string {
  const mac = crypto.createHmac('sha256', secret).update(`${timestampSec}.${payloadJson}`).digest('hex');
  return `t=${timestampSec},v1=${mac}`;
}

export function sanitizeFilename(originalName: string): string {
  const base = path.basename(originalName || 'document.txt').replace(/[\x00-\x1f\x7f<>:"/\\|?*]+/g, '_').trim();
  return base.slice(0, 200) || 'document.txt';
}
