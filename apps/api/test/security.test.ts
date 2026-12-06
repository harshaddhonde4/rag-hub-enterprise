import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isValidProductionJwtSecret, loadConfig } from '../src/config.js';
import { computeMerkleRoot } from '../src/db.js';
import { extractText } from '../src/ingestion.js';
import { renderPrometheusMetrics, resetMetricsForTests } from '../src/metrics.js';
import {
  assertSafeWebhookUrl,
  hasRoleCapability,
  isPrivateOrReservedIp,
  sanitizeFilename,
  signWebhookPayload
} from '../src/security.js';

describe('Production Configuration & Fail-Fast Guards', () => {
  it('should reject missing or weak JWT secrets in production mode', () => {
    assert.equal(isValidProductionJwtSecret(undefined), false);
    assert.equal(isValidProductionJwtSecret('short-secret'), false);
    assert.equal(isValidProductionJwtSecret('development-only-secret-change-me'), false);
    assert.equal(isValidProductionJwtSecret('replace-this-before-production'), false);
    assert.equal(isValidProductionJwtSecret('a-strong-32-byte-random-enterprise-jwt-secret-key'), true);

    assert.throws(() => loadConfig({ NODE_ENV: 'production' }), /FATAL: In production, JWT_SECRET/);
    assert.throws(
      () => loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'development-only-secret-change-me' }),
      /FATAL/
    );

    const valid = loadConfig({
      NODE_ENV: 'production',
      JWT_SECRET: '9c6f8e2b7a1d4f3c8e5a2b9d0c7f4a1e6b3d8c5a2f9e1b4d',
      WEB_ORIGIN: 'https://app.example.com, https://admin.example.com',
      PORT: '8080'
    });
    assert.equal(valid.port, 8080);
    assert.deepEqual(valid.webOrigins, ['https://app.example.com', 'https://admin.example.com']);
  });
});

describe('Canonical RBAC Least-Privilege Matrix', () => {
  it('should enforce least-privilege capabilities across roles', () => {
    // Member: query & analyze only, no ingestion/deletion/audit/admin
    assert.equal(hasRoleCapability('member', 'rag:query'), true);
    assert.equal(hasRoleCapability('member', 'documents:read'), true);
    assert.equal(hasRoleCapability('member', 'documents:analyze'), true);
    assert.equal(hasRoleCapability('member', 'documents:write'), false);
    assert.equal(hasRoleCapability('member', 'documents:delete'), false);
    assert.equal(hasRoleCapability('member', 'audit:read'), false);

    // Department Admin: can ingest & delete in assigned depts, not tenant admin/audit
    assert.equal(hasRoleCapability('department_admin', 'documents:write'), true);
    assert.equal(hasRoleCapability('department_admin', 'documents:delete'), true);
    assert.equal(hasRoleCapability('department_admin', 'audit:read'), false);
    assert.equal(hasRoleCapability('department_admin', 'admin:users'), false);

    // Auditor: strictly read-only compliance & observability
    assert.equal(hasRoleCapability('auditor', 'documents:read'), true);
    assert.equal(hasRoleCapability('auditor', 'audit:read'), true);
    assert.equal(hasRoleCapability('auditor', 'audit:verify'), true);
    assert.equal(hasRoleCapability('auditor', 'audit:export'), true);
    assert.equal(hasRoleCapability('auditor', 'observability:read'), true);
    assert.equal(hasRoleCapability('auditor', 'rag:query'), false);
    assert.equal(hasRoleCapability('auditor', 'documents:write'), false);
    assert.equal(hasRoleCapability('auditor', 'documents:delete'), false);

    // Tenant Admin: full tenant capabilities
    assert.equal(hasRoleCapability('tenant_admin', 'admin:users'), true);
    assert.equal(hasRoleCapability('tenant_admin', 'developer:write'), true);
  });
});

describe('SSRF Guard, Webhook Signing, and Upload Hygiene', () => {
  it('should classify private, loopback, and link-local IP ranges as unsafe', () => {
    assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
    assert.equal(isPrivateOrReservedIp('10.12.0.5'), true);
    assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
    assert.equal(isPrivateOrReservedIp('172.16.0.1'), true);
    assert.equal(isPrivateOrReservedIp('192.168.1.1'), true);
    assert.equal(isPrivateOrReservedIp('::1'), true);
    assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
    assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
  });

  it('should reject insecure or internal webhook URLs and accept HTTPS external endpoints', async () => {
    await assert.rejects(() => assertSafeWebhookUrl('http://example.com/hook'), /HTTPS/);
    await assert.rejects(() => assertSafeWebhookUrl('https://169.254.169.254/latest/meta-data'), /private/);
    await assert.rejects(() => assertSafeWebhookUrl('https://localhost/hook'), /internal/);
    await assert.rejects(() => assertSafeWebhookUrl('https://user:pass@example.com/hook'), /credentials/);

    const valid = await assertSafeWebhookUrl('https://siem.enterprise.example.com/webhooks/raghub');
    assert.equal(valid.hostname, 'siem.enterprise.example.com');
  });

  it('should produce deterministic HMAC-SHA256 webhook signatures', () => {
    const sig1 = signWebhookPayload('whsec_test_123', 1730000000, '{"event":"ping"}');
    const sig2 = signWebhookPayload('whsec_test_123', 1730000000, '{"event":"ping"}');
    const sigDiff = signWebhookPayload('whsec_other', 1730000000, '{"event":"ping"}');
    assert.equal(sig1, sig2);
    assert.notEqual(sig1, sigDiff);
    assert.match(sig1, /^t=1730000000,v1=[0-9a-f]{64}$/);
  });

  it('should sanitize path traversal and control characters in filenames', () => {
    assert.equal(sanitizeFilename('../../etc/passwd'), 'passwd');
    assert.equal(sanitizeFilename('report\x00<v1>.pdf'), 'report_v1_.pdf');
  });

  it('should validate magic bytes for PDF/DOCX and syntax for JSON uploads', async () => {
    const fakePdf = {
      originalname: 'evil.pdf',
      mimetype: 'application/pdf',
      buffer: Buffer.from('not-a-pdf-file')
    } as Express.Multer.File;
    await assert.rejects(() => extractText(fakePdf), /Invalid PDF signature/);

    const fakeDocx = {
      originalname: 'evil.docx',
      mimetype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: Buffer.from('not-a-zip')
    } as Express.Multer.File;
    await assert.rejects(() => extractText(fakeDocx), /Invalid DOCX signature/);

    const badJson = {
      originalname: 'broken.json',
      mimetype: 'application/json',
      buffer: Buffer.from('{bad json')
    } as Express.Multer.File;
    await assert.rejects(() => extractText(badJson), /invalid JSON syntax/);

    const goodMd = {
      originalname: 'policy.md',
      mimetype: 'text/markdown',
      buffer: Buffer.from('# Policy\nAll access must be audited.')
    } as Express.Multer.File;
    assert.match(await extractText(goodMd), /All access must be audited/);
  });
});

describe('Merkle Root & Prometheus Metrics', () => {
  it('should compute deterministic binary Merkle root sensitive to tampering', () => {
    const h1 = 'a'.repeat(64);
    const h2 = 'b'.repeat(64);
    const h3 = 'c'.repeat(64);
    const root1 = computeMerkleRoot([h1, h2, h3]);
    const root2 = computeMerkleRoot([h1, h2, h3]);
    const tampered = computeMerkleRoot([h1, 'd'.repeat(64), h3]);
    assert.equal(root1, root2);
    assert.notEqual(root1, tampered);
  });

  it('should render Prometheus metrics text format', () => {
    resetMetricsForTests();
    const text = renderPrometheusMetrics();
    assert.match(text, /# TYPE raghub_http_requests_total counter/);
    assert.match(text, /raghub_process_uptime_seconds \d+/);
  });
});
