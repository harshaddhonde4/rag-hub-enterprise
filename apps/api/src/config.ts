import 'dotenv/config';

export const DEFAULT_DEV_JWT_SECRET = 'development-only-secret-change-me';

export interface AppConfig {
  nodeEnv: string;
  port: number;
  databaseUrl: string;
  dbRlsRole: string;
  jwtSecret: string;
  webOrigins: string[];
  groqApiKey: string;
  groqModel: string;
  openaiApiKey: string;
  openaiModel: string;
  openaiEmbeddingModel: string;
  webhookAllowLocalHttp: boolean;
}

export function isValidProductionJwtSecret(secret: string | undefined): boolean {
  if (!secret) return false;
  const trimmed = secret.trim();
  if (trimmed.length < 32) return false;
  const insecureDefaults = new Set([
    DEFAULT_DEV_JWT_SECRET,
    'replace-this-before-production',
    'replace-with-a-long-random-secret',
    'replace-this-with-a-32-byte-secret-key-before-prod',
    'secret',
    'changeme'
  ]);
  return !insecureDefaults.has(trimmed);
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = env.NODE_ENV || 'development';
  const rawSecret = env.JWT_SECRET;

  if (nodeEnv === 'production' && !isValidProductionJwtSecret(rawSecret)) {
    throw new Error(
      'FATAL: In production, JWT_SECRET must be set to a cryptographically strong secret of at least 32 characters.'
    );
  }

  const parsedPort = Number(env.PORT || 4000);
  const port = Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 4000;

  const rawOrigin = env.WEB_ORIGIN || 'http://localhost:5173';
  const webOrigins = rawOrigin
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);

  return {
    nodeEnv,
    port,
    databaseUrl: env.DATABASE_URL || 'postgresql://raghub:raghub@localhost:5432/raghub',
    dbRlsRole: (env.DB_RLS_ROLE ?? 'raghub_app').trim(),
    jwtSecret: rawSecret && rawSecret.trim() ? rawSecret.trim() : DEFAULT_DEV_JWT_SECRET,
    webOrigins: webOrigins.length ? webOrigins : ['http://localhost:5173'],
    groqApiKey: (env.GROQ_API_KEY || '').trim(),
    groqModel: (env.GROQ_LLM_MODEL || 'qwen/qwen3.8-27b').trim(),
    openaiApiKey: (env.OPENAI_API_KEY || '').trim(),
    openaiModel: (env.OPENAI_LLM_MODEL || 'gpt-4o-mini').trim(),
    openaiEmbeddingModel: (env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-small').trim(),
    webhookAllowLocalHttp: env.WEBHOOK_ALLOW_LOCAL_HTTP === 'true' || nodeEnv === 'test'
  };
}

export const config = loadConfig();
