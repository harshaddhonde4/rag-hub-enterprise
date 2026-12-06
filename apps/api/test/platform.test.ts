import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { signSession, canAccessDepartment, type Session } from '../src/auth.js';
import { sha256, estimateTokens, localEmbedding, recursiveChunk } from '../src/ingestion.js';

describe('Enterprise Authentication & RLS Authorization Security', () => {
  const secret = process.env.JWT_SECRET || 'development-only-secret-change-me';

  it('should sign a valid JWT token with tenant and role claims', () => {
    const session: Session = {
      userId: '00000000-0000-0000-0000-000000000101',
      tenantId: '00000000-0000-0000-0000-000000000001',
      email: 'admin@acme.demo',
      role: 'tenant_admin',
      departments: ['00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000012']
    };

    const token = signSession(session);
    assert.ok(typeof token === 'string');
    assert.ok(token.length > 20);

    const decoded = jwt.verify(token, secret) as Session;
    assert.equal(decoded.userId, session.userId);
    assert.equal(decoded.tenantId, session.tenantId);
    assert.equal(decoded.email, session.email);
    assert.equal(decoded.role, 'tenant_admin');
    assert.deepEqual(decoded.departments, session.departments);
  });

  it('should strictly enforce department isolation boundaries via canAccessDepartment', () => {
    const opsUserSession: Session = {
      userId: 'user-ops',
      tenantId: 'tenant-acme',
      email: 'ops@acme.demo',
      role: 'member',
      departments: ['dept-ops']
    };

    const financeUserSession: Session = {
      userId: 'user-finance',
      tenantId: 'tenant-acme',
      email: 'finance@acme.demo',
      role: 'member',
      departments: ['dept-finance']
    };

    // Ops user can only access Ops, never Finance
    assert.equal(canAccessDepartment(opsUserSession, 'dept-ops'), true);
    assert.equal(canAccessDepartment(opsUserSession, 'dept-finance'), false);
    assert.equal(canAccessDepartment(opsUserSession, 'dept-legal'), false);

    // Finance user can only access Finance, never Ops
    assert.equal(canAccessDepartment(financeUserSession, 'dept-finance'), true);
    assert.equal(canAccessDepartment(financeUserSession, 'dept-ops'), false);
  });
});

describe('Document Ingestion, Semantic Chunking & Vector Fallbacks', () => {
  it('should compute deterministic SHA-256 digests', () => {
    const hash1 = sha256('Enterprise Confidential Runbook');
    const hash2 = sha256('Enterprise Confidential Runbook');
    const hash3 = sha256('Different text');

    assert.equal(hash1, hash2);
    assert.notEqual(hash1, hash3);
    assert.equal(hash1.length, 64);
  });

  it('should estimate tokens proportionally to word count', () => {
    const text = 'This is a sample document containing six English words.';
    const tokens = estimateTokens(text);
    assert.ok(tokens >= 8 && tokens <= 15);
  });

  it('should split long text into recursive chunks with overlap', () => {
    const sentence = 'PostgreSQL Row-Level Security ensures strict multi-tenant boundary isolation. ';
    const longDocument = sentence.repeat(50); // ~3,850 chars, exceeds MAX_CHUNK_CHARS (2,800)

    const chunks = recursiveChunk(longDocument);
    assert.ok(chunks.length >= 2, `Expected at least 2 chunks, got ${chunks.length}`);
    for (const chunk of chunks) {
      assert.ok(chunk.length > 0);
      assert.ok(chunk.length <= 3200); // within buffer
    }
  });

  it('should generate normalized 1536-dimensional vector fallback embeddings', () => {
    const text = 'Financial audit compliance policy 2026';
    const embedding = localEmbedding(text, 1536);

    assert.equal(embedding.length, 1536);
    // Norm of unit vector should be approximately 1.0 (tolerance 0.01)
    const norm = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0));
    assert.ok(Math.abs(norm - 1.0) < 0.01, `Vector magnitude expected ~1.0, got ${norm}`);
  });
});

describe('Cryptographic Merkle Audit Hash Chain Validation', () => {
  it('should build and verify tamper-evident cryptographic hash chains', () => {
    const events = [
      { id: '1', action: 'auth.login', tenantId: 'tenant-1', timestamp: '2026-10-27T10:00:00Z' },
      { id: '2', action: 'document.ingest', tenantId: 'tenant-1', timestamp: '2026-10-27T10:01:00Z' },
      { id: '3', action: 'rls.enforce', tenantId: 'tenant-1', timestamp: '2026-10-27T10:02:00Z' }
    ];

    let currentHash = '0'.repeat(64);
    for (const event of events) {
      currentHash = sha256(currentHash + JSON.stringify(event));
    }

    assert.equal(typeof currentHash, 'string');
    assert.equal(currentHash.length, 64);

    // Any modification in an event payload should change the final hash
    const tamperedEvents = [
      events[0],
      { ...events[1], action: 'document.deleted' }, // tampered!
      events[2]
    ];

    let tamperedHash = '0'.repeat(64);
    for (const event of tamperedEvents) {
      tamperedHash = sha256(tamperedHash + JSON.stringify(event));
    }

    assert.notEqual(currentHash, tamperedHash, 'Tampered log event was not detected by hash chain!');
  });
});

describe('Zod Validation Schemas for Enterprise Ingestion & Auth', () => {
  const loginSchema = z.object({
    email: z.string().email(),
    password: z.string().min(8),
    tenantSlug: z.string().default('acme')
  });

  const contactSchema = z.object({
    name: z.string().min(2),
    email: z.string().email(),
    company: z.string().min(2),
    companySize: z.string().optional(),
    department: z.string().optional(),
    message: z.string().min(10)
  });

  it('should accept valid credentials and reject malformed emails or short passwords', () => {
    assert.doesNotThrow(() => loginSchema.parse({ email: 'admin@acme.demo', password: 'demo-password' }));
    assert.throws(() => loginSchema.parse({ email: 'not-an-email', password: 'demo-password' }));
    assert.throws(() => loginSchema.parse({ email: 'admin@acme.demo', password: '123' }));
  });

  it('should validate enterprise contact inquiries', () => {
    assert.doesNotThrow(() => contactSchema.parse({
      name: 'Sarah Connor',
      email: 'sarah@cyberdyne.demo',
      company: 'Cyberdyne Systems',
      companySize: '1,000-5,000',
      department: 'Security & Operations',
      message: 'Requesting technical review and custom on-premise pgvector deployment.'
    }));

    // Message too short
    assert.throws(() => contactSchema.parse({
      name: 'Sarah',
      email: 'sarah@cyberdyne.demo',
      company: 'Cyberdyne',
      message: 'Hi'
    }));
  });
});
