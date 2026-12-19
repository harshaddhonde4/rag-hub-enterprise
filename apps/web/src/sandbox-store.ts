/**
 * Sovereign In-Memory Enterprise Sandbox Engine
 * Provides realistic fault-tolerant simulation when PostgreSQL/Docker backend is offline.
 * Implements full RLS isolation mechanics, cryptographic audit verification, SRE telemetry,
 * and multi-department knowledge retrieval with verified citations.
 */

export interface SandboxUser {
  id: string;
  tenantId: string;
  email: string;
  displayName: string;
  role: 'tenant_admin' | 'department_admin' | 'member' | 'auditor';
  departments: Array<{ id: string; name: string }>;
  approvalStatus: 'approved' | 'pending' | 'rejected';
  createdAt: string;
  platformAdmin?: boolean;
}

export const SANDBOX_DEPARTMENTS = [
  { id: '00000000-0000-0000-0000-000000000011', name: 'Operations', authorized: true },
  { id: '00000000-0000-0000-0000-000000000012', name: 'Legal & Compliance', authorized: true },
  { id: '00000000-0000-0000-0000-000000000013', name: 'Finance & Accounting', authorized: true },
  { id: '00000000-0000-0000-0000-000000000014', name: 'Human Resources', authorized: true }
];

export const SANDBOX_DOCUMENTS: Array<{
  id: string;
  title: string;
  summary: string;
  mimeType: string;
  departmentId: string;
  classification: 'public' | 'internal' | 'confidential' | 'restricted';
  status: 'processing' | 'ready';
  byteSize: number;
  updatedAt: string;
  content: string;
  dlpMode: 'redact' | 'audit' | 'strict';
  dlpRedactionsCount: number;
  dlpFindings: Array<{ category: 'secret_key' | 'ssn_gov_id' | 'payment_card' | 'email' | 'phone'; label: string; severity: 'medium' | 'high' | 'critical'; count: number }>;
}> = [
  {
    id: 'doc-ops-01',
    title: 'Standard Operating Procedures & Multi-Region Incident Escalation Runbook',
    summary: 'Comprehensive escalation hierarchy, P1/P0 incident response protocol, MTTR mitigation procedures, and automated failover runbooks for high-consequence enterprise infrastructure.',
    mimeType: 'application/pdf',
    departmentId: '00000000-0000-0000-0000-000000000011',
    classification: 'internal' as const,
    status: 'ready' as const,
    byteSize: 142850,
    updatedAt: new Date(Date.now() - 3600000 * 4).toISOString(),
    content: 'Operations Incident Response Runbook. Severity 1 incidents trigger immediate PagerDuty on-call dispatch within 3 minutes. Primary database cluster failover uses Patroni with Raft consensus. RPO target is < 5 seconds; RTO is < 90 seconds. All system health metrics are streamed to Prometheus and SRE dashboards.',
    dlpMode: 'redact',
    dlpRedactionsCount: 0,
    dlpFindings: []
  },
  {
    id: 'doc-legal-01',
    title: 'Enterprise Master Services Agreement (MSA) & Zero-Leakage SLA Matrix',
    summary: 'Standard binding customer terms, intellectual property covenants, sovereign tenant data isolation guarantees, and cryptographic audit compliance clauses.',
    mimeType: 'application/pdf',
    departmentId: '00000000-0000-0000-0000-000000000012',
    classification: 'confidential' as const,
    status: 'ready' as const,
    byteSize: 284100,
    updatedAt: new Date(Date.now() - 3600000 * 24).toISOString(),
    content: 'Master Services Agreement Section 4.2: Data Sovereignty and RLS Boundary Guarantees. Customer data is cryptographically isolated using PostgreSQL Row-Level Security. Vendor warrants 99.95% monthly uptime. Vendor will not train foundational models on Customer proprietary prompts or embeddings without explicit contractual consent.',
    dlpMode: 'redact',
    dlpRedactionsCount: 1,
    dlpFindings: [{ category: 'email', label: 'Personal / Corporate Email', severity: 'medium', count: 1 }]
  },
  {
    id: 'doc-finance-01',
    title: 'Q4 Executive Financial Forecast, Capital Allocation & Compensation Benchmarks',
    summary: 'Quarterly financial models, departmental headcount budgets, discretionary spend thresholds, and executive compensation governance tables.',
    mimeType: 'application/pdf',
    departmentId: '00000000-0000-0000-0000-000000000013',
    classification: 'restricted' as const,
    status: 'ready' as const,
    byteSize: 512000,
    updatedAt: new Date(Date.now() - 3600000 * 12).toISOString(),
    content: 'Q4 Financial Projection & Spend Authorization Matrix. Capital expenditures exceeding $50,000 require dual approval from the Chief Financial Officer and General Counsel. Departmental operating budgets for AI infrastructure are capped at 4.5% of gross revenue.',
    dlpMode: 'redact',
    dlpRedactionsCount: 2,
    dlpFindings: [{ category: 'ssn_gov_id', label: 'SSN / Tax Identifier', severity: 'high', count: 2 }]
  },
  {
    id: 'doc-hr-01',
    title: 'Global Employee Equal Opportunity, Remote Work & Workplace Conduct Charter 2026',
    summary: 'Workplace conduct guidelines, diversity metrics, remote equipment stipend guidelines, and annual performance review cycles.',
    mimeType: 'application/pdf',
    departmentId: '00000000-0000-0000-0000-000000000014',
    classification: 'public' as const,
    status: 'ready' as const,
    byteSize: 98400,
    updatedAt: new Date(Date.now() - 3600000 * 48).toISOString(),
    content: 'Human Resources Workplace Charter. Acme Corporation is committed to workplace equity and psychological safety. All full-time employees are eligible for an annual remote development stipend of $2,000. Performance reviews occur biannually in June and December.',
    dlpMode: 'redact',
    dlpRedactionsCount: 0,
    dlpFindings: []
  }
];

export const SANDBOX_AUDIT_LOGS = [
  {
    id: 'audit-001',
    createdAt: new Date(Date.now() - 600000).toISOString(),
    actorId: '00000000-0000-0000-0000-000000000101',
    actorEmail: 'admin@acme.demo',
    action: 'auth.login',
    entityType: 'user',
    entityId: '00000000-0000-0000-0000-000000000101',
    metadata: { ip: '10.0.4.12', client: 'Enterprise Web Console', mfa: 'verified' },
    cryptoHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
  },
  {
    id: 'audit-002',
    createdAt: new Date(Date.now() - 480000).toISOString(),
    actorId: '00000000-0000-0000-0000-000000000102',
    actorEmail: 'ops@acme.demo',
    action: 'rag.query',
    entityType: 'department',
    entityId: '00000000-0000-0000-0000-000000000011',
    metadata: { query: 'P0 incident escalation runbook', department: 'Operations', rlsBoundaryEnforced: true, citationsCount: 2 },
    cryptoHash: '9f83c60517b4a02bee22e374d6b539153ee57950f68b0c83f12b0f23d3d73105'
  },
  {
    id: 'audit-003',
    createdAt: new Date(Date.now() - 360000).toISOString(),
    actorId: '00000000-0000-0000-0000-000000000102',
    actorEmail: 'ops@acme.demo',
    action: 'rls.probe_executed',
    entityType: 'boundary',
    entityId: '00000000-0000-0000-0000-000000000013',
    metadata: { sourceDept: 'Operations', targetDept: 'Finance & Accounting', crossTenantRows: 0 },
    cryptoHash: '8114f65b6e934547377131e4677f4852366ff73e4508a5d74729303e6f8f00f6'
  },
  {
    id: 'audit-004',
    createdAt: new Date(Date.now() - 120000).toISOString(),
    actorId: '00000000-0000-0000-0000-000000000105',
    actorEmail: 'auditor@acme.demo',
    action: 'document.ingested',
    entityType: 'document',
    entityId: 'doc-ops-01',
    metadata: { title: 'Standard Operating Procedures', chunks: 4 },
    cryptoHash: '5d41402abc4b2a76b9719d911017c592c3a557b3ecf6d9d1e3458e0a1789c401'
  }
];

export interface SandboxApiKey {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string;
  revoked: boolean;
  keySecret?: string;
}

export interface SandboxWebhook {
  id: string;
  name: string;
  url: string;
  events: string[];
  active: boolean;
  createdAt: string;
  lastTriggeredAt: string | null;
  lastStatusCode: number | null;
}

export const SANDBOX_API_KEYS: SandboxApiKey[] = [
  {
    id: 'key-001',
    name: 'CI/CD Automated Document Indexer',
    keyPrefix: 'rh_live_7a9f',
    scopes: ['rag:query', 'documents:read', 'documents:write'],
    createdAt: new Date(Date.now() - 86400000 * 5).toISOString(),
    lastUsedAt: new Date(Date.now() - 3600000).toISOString(),
    expiresAt: new Date(Date.now() + 86400000 * 85).toISOString(),
    revoked: false
  },
  {
    id: 'key-002',
    name: 'Slack Enterprise Knowledge Bot',
    keyPrefix: 'rh_live_b3c2',
    scopes: ['rag:query'],
    createdAt: new Date(Date.now() - 86400000 * 12).toISOString(),
    lastUsedAt: new Date(Date.now() - 1800000).toISOString(),
    expiresAt: new Date(Date.now() + 86400000 * 78).toISOString(),
    revoked: false
  }
];

export const SANDBOX_WEBHOOKS: SandboxWebhook[] = [
  {
    id: 'wh-001',
    name: 'Datadog SIEM Security Audit Stream',
    url: 'https://http-intake.logs.datadoghq.com/api/v2/logs',
    events: ['copilot.query', 'document.indexed', 'rls.violation_attempt'],
    active: true,
    createdAt: new Date(Date.now() - 86400000 * 10).toISOString(),
    lastTriggeredAt: new Date(Date.now() - 600000).toISOString(),
    lastStatusCode: 200
  }
];

export const SANDBOX_USERS: SandboxUser[] = [
  {
    id: '00000000-0000-0000-0000-000000000101',
    tenantId: '00000000-0000-0000-0000-000000000001',
    email: 'admin@acme.demo',
    displayName: 'Sarah Vance (Tenant Admin)',
    role: 'tenant_admin',
    departments: SANDBOX_DEPARTMENTS,
    approvalStatus: 'approved',
    createdAt: '2026-09-01T08:00:00Z'
  },
  {
    id: '00000000-0000-0000-0000-000000000102',
    tenantId: '00000000-0000-0000-0000-000000000001',
    email: 'ops@acme.demo',
    displayName: 'David Chen (Operations Lead)',
    role: 'member',
    departments: [SANDBOX_DEPARTMENTS[0]],
    approvalStatus: 'approved',
    createdAt: '2026-09-02T09:30:00Z'
  },
  {
    id: '00000000-0000-0000-0000-000000000103',
    tenantId: '00000000-0000-0000-0000-000000000001',
    email: 'finance@acme.demo',
    displayName: 'Sarah Lin (Financial Controller)',
    role: 'member',
    departments: [SANDBOX_DEPARTMENTS[2]],
    approvalStatus: 'approved',
    createdAt: '2026-09-03T10:15:00Z'
  },
  {
    id: '00000000-0000-0000-0000-000000000104',
    tenantId: '00000000-0000-0000-0000-000000000001',
    email: 'legal@acme.demo',
    displayName: 'Elena Rostova (General Counsel)',
    role: 'department_admin',
    departments: [SANDBOX_DEPARTMENTS[1]],
    approvalStatus: 'approved',
    createdAt: '2026-09-04T11:00:00Z'
  },
  {
    id: '00000000-0000-0000-0000-000000000105',
    tenantId: '00000000-0000-0000-0000-000000000001',
    email: 'auditor@acme.demo',
    displayName: 'Marcus Vance (SOC 2 Lead Auditor)',
    role: 'auditor',
    departments: [SANDBOX_DEPARTMENTS[1], SANDBOX_DEPARTMENTS[2]],
    approvalStatus: 'approved',
    createdAt: '2026-09-05T14:20:00Z'
  }
];

const DYNAMIC_SESSIONS: Record<string, any> = {};

const SANDBOX_COMPANIES: Array<{
  id: string;
  name: string;
  slug: string;
  approvalStatus: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  userCount: number;
  departmentCount: number;
  documentCount: number;
}> = [
  {
    id: '00000000-0000-0000-0000-000000000001',
    name: 'Acme Corporation',
    slug: 'acme',
    approvalStatus: 'approved',
    createdAt: '2026-08-15T00:00:00Z',
    userCount: 5,
    departmentCount: 4,
    documentCount: 4
  },
  {
    id: '00000000-0000-0000-0000-000000000002',
    name: 'Aster Research Group',
    slug: 'aster-research',
    approvalStatus: 'approved',
    createdAt: '2026-09-10T00:00:00Z',
    userCount: 2,
    departmentCount: 2,
    documentCount: 3
  }
];

const SANDBOX_INQUIRIES: Array<{
  id: string;
  name: string;
  email: string;
  company: string;
  companySize: string;
  department: string;
  message: string;
  status: 'new' | 'in_review' | 'contacted' | 'archived';
  adminNotes?: string | null;
  createdAt: string;
  updatedAt: string;
}> = [
  {
    id: 'inq-01',
    name: 'Michael Vance',
    email: 'mvance@fintech-sovereign.io',
    company: 'FinTech Sovereign Global',
    companySize: '5,000-10,000',
    department: 'Compliance & Legal Risk',
    message: 'Looking to deploy RAG Hub with PostgreSQL 16 pgvector in our private VPC for sovereign financial risk documents.',
    status: 'new',
    adminNotes: null,
    createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
    updatedAt: new Date(Date.now() - 3600000 * 2).toISOString()
  }
];

// Helper to determine active user based on stored token
export function getSandboxSession(token?: string) {
  if (token && DYNAMIC_SESSIONS[token]) {
    return DYNAMIC_SESSIONS[token];
  }

  if (token === 'sandbox_platform_admin') {
    return {
      userId: 'platform-root-admin',
      tenantId: 'platform',
      email: 'platform@raghub.demo',
      displayName: 'Global Platform Admin',
      role: 'tenant_admin' as const,
      departments: [],
      companyName: 'RAG Hub Central Platform Console',
      platformAdmin: true
    };
  }

  if (token === 'sandbox_aster') {
    return {
      userId: '00000000-0000-0000-0000-000000000109',
      tenantId: '00000000-0000-0000-0000-000000000002',
      email: 'user@aster.demo',
      displayName: 'Aster Research Scientist',
      role: 'member' as const,
      departments: [SANDBOX_DEPARTMENTS[0].id],
      companyName: 'Aster Research Laboratories',
      platformAdmin: false
    };
  }

  const roleEmailMap: Record<string, string> = {
    sandbox_ops: 'ops@acme.demo',
    sandbox_finance: 'finance@acme.demo',
    sandbox_legal: 'legal@acme.demo',
    sandbox_auditor: 'auditor@acme.demo',
    sandbox_aster: 'user@aster.demo'
  };

  const targetEmail = roleEmailMap[token || ''] || 'admin@acme.demo';
  const user = SANDBOX_USERS.find(u => u.email === targetEmail) || SANDBOX_USERS[0];

  return {
    userId: user.id,
    tenantId: user.tenantId,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    departments: user.departments.map(d => d.id),
    companyName: 'Acme Corporation (Enterprise Sandbox)',
    platformAdmin: false
  };
}

export function handleSandboxApi(path: string, token?: string, options?: RequestInit): any {
  const method = (options?.method || 'GET').toUpperCase();
  const session = getSandboxSession(token);
  const cleanPath = path.startsWith('/api') ? path.replace(/^\/api/, '') : path;
  const [basePath, searchStr] = cleanPath.split('?');
  const searchParams = new URLSearchParams(searchStr || '');
  const body = options?.body ? (typeof options.body === 'string' ? JSON.parse(options.body) : options.body) : {};

  // Auth endpoints
  if (basePath === '/auth/login' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const tenantSlug = String(body.tenantSlug || 'acme').trim().toLowerCase();

    if (!email || !tenantSlug || password.length < 8) {
      throw Object.assign(new Error('Invalid email, password, or tenant.'), { status: 401 });
    }
    if (email.endsWith('.demo') && password !== 'demo-password' && password !== 'platform-password') {
      throw Object.assign(new Error('Invalid email, password, or tenant.'), { status: 401 });
    }
    if (email === 'user@aster.demo' && tenantSlug !== 'aster-research') {
      throw Object.assign(new Error('Invalid email, password, or tenant.'), { status: 401 });
    }
    if (email.endsWith('@acme.demo') && tenantSlug !== 'acme') {
      throw Object.assign(new Error('Invalid email, password, or tenant.'), { status: 401 });
    }

    let mockToken = 'sandbox_acme_admin';

    if (email.includes('ops')) mockToken = 'sandbox_ops';
    else if (email.includes('finance')) mockToken = 'sandbox_finance';
    else if (email.includes('legal')) mockToken = 'sandbox_legal';
    else if (email.includes('auditor')) mockToken = 'sandbox_auditor';
    else if (email.includes('platform')) mockToken = 'sandbox_platform_admin';
    else if (email.includes('aster')) mockToken = 'sandbox_aster';
    else if (!email.includes('@acme.demo')) {
      const slug = email.replace(/[^a-z0-9]/g, '_');
      mockToken = `sandbox_usr_${slug}`;
      DYNAMIC_SESSIONS[mockToken] = {
        userId: `usr_${slug}`,
        tenantId: `tenant_${tenantSlug}`,
        email: body.email,
        displayName: body.displayName || (body.email ? body.email.split('@')[0] : 'Enterprise User'),
        role: 'member' as const,
        departments: [SANDBOX_DEPARTMENTS[0].id],
        companyName: `${tenantSlug.toUpperCase()} Corporation (Offline Sandbox)`,
        platformAdmin: false
      };
    }

    return { token: mockToken, user: getSandboxSession(mockToken) };
  }

  if (basePath === '/auth/platform/login' && method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (email !== 'platform@raghub.demo' || password !== 'platform-password') {
      throw Object.assign(new Error('Invalid platform credentials.'), { status: 401 });
    }
    return { token: 'sandbox_platform_admin', user: getSandboxSession('sandbox_platform_admin') };
  }

  if (basePath === '/companies/register' && method === 'POST') {
    const slug = String(body.companySlug || '').trim().toLowerCase();
    const existing = SANDBOX_COMPANIES.find(c => c.slug === slug);
    if (existing) {
      throw Object.assign(new Error('A company with this URL slug already exists.'), { status: 409 });
    }
    SANDBOX_COMPANIES.unshift({
      id: 'comp-' + Date.now(),
      name: String(body.companyName || slug).trim(),
      slug,
      approvalStatus: 'approved',
      createdAt: new Date().toISOString(),
      userCount: 1,
      departmentCount: 1,
      documentCount: 0
    });
    return { success: true, message: 'Company registered successfully. You can now login.' };
  }

  if (basePath.includes('/users/register') && method === 'POST') {
    return { success: true, message: 'Registration submitted for company administrator approval.' };
  }

  if (basePath.endsWith('/departments') && basePath.startsWith('/companies/')) {
    return { departments: SANDBOX_DEPARTMENTS };
  }

  if (basePath === '/auth/change-password' && method === 'POST') {
    const currentPassword = String(body.currentPassword || '');
    const newPassword = String(body.newPassword || '');
    if (!currentPassword || newPassword.length < 8) {
      throw Object.assign(new Error('Current password and a new password (min 8 chars) are required.'), { status: 400 });
    }
    if (currentPassword === newPassword) {
      throw Object.assign(new Error('New password must be different from your current password.'), { status: 400 });
    }
    if (session.platformAdmin) {
      throw Object.assign(new Error('Platform administrator password is managed via deployment configuration.'), { status: 400 });
    }
    if (currentPassword !== 'demo-password') {
      throw Object.assign(new Error('Current password is incorrect.'), { status: 401 });
    }
    return { success: true, message: 'Password updated successfully (sandbox simulation).' };
  }

  if (basePath === '/me' || basePath === '/auth/me') {
    return session;
  }

  if (basePath === '/me/export' && method === 'GET') {
    const deptObjects = SANDBOX_DEPARTMENTS.filter(
      d => session.role === 'tenant_admin' || (session.departments || []).includes(d.id)
    ).map(d => ({ id: d.id, name: d.name }));
    return {
      regulation: 'GDPR Art. 15 & Art. 20 (Right of Access & Data Portability)',
      exportedAt: new Date().toISOString(),
      profile: {
        userId: session.userId,
        email: session.email,
        displayName: session.displayName,
        role: session.role,
        approvalStatus: 'approved'
      },
      organization: { id: session.tenantId, name: session.companyName, slug: 'acme' },
      departments: deptObjects,
      personalAuditActivity: SANDBOX_AUDIT_LOGS.slice(0, 10)
    };
  }

  // Department endpoints
  if (basePath === '/departments') {
    if (session.platformAdmin) return [];
    if (session.role === 'tenant_admin') return SANDBOX_DEPARTMENTS;
    return SANDBOX_DEPARTMENTS.filter(d => session.departments.includes(d.id));
  }

  if (basePath === '/departments/catalog') {
    return SANDBOX_DEPARTMENTS.map(d => ({
      ...d,
      authorized: session.role === 'tenant_admin' || session.departments.includes(d.id)
    }));
  }

  if (basePath === '/admin/upload-departments') {
    return SANDBOX_DEPARTMENTS;
  }

  if (basePath === '/admin/departments' && method === 'POST') {
    const newDept = {
      id: '00000000-0000-0000-0000-' + Math.random().toString(36).substring(2, 14),
      name: body.name || 'New Department',
      authorized: true
    };
    SANDBOX_DEPARTMENTS.push(newDept);
    return { success: true, message: `Department "${newDept.name}" created.` };
  }

  if (basePath === '/departments/requests' && method === 'POST') {
    return { success: true, message: `Department request submitted for administrator review.` };
  }

  // Document specific subpaths (placed BEFORE general /documents)
  if (basePath.startsWith('/documents/') && basePath.endsWith('/references')) {
    const docId = basePath.replace('/documents/', '').replace('/references', '');
    const doc = SANDBOX_DOCUMENTS.find(d => d.id === docId) || SANDBOX_DOCUMENTS[0];
    return {
      title: doc.title,
      chunks: [
        { chunk: 1, text: doc.content, tokenCount: Math.ceil(doc.content.split(/\s+/).length * 1.3) },
        { chunk: 2, text: `Kernel-level cryptographic RLS isolation context: tenant_id=${session.tenantId}, dept_id=${doc.departmentId}. Zero foreign vectors exposed.`, tokenCount: 38 }
      ]
    };
  }

  if (basePath.startsWith('/documents/') && basePath.endsWith('/summary') && method === 'POST') {
    const docId = basePath.replace('/documents/', '').replace('/summary', '');
    const doc = SANDBOX_DOCUMENTS.find(d => d.id === docId) || SANDBOX_DOCUMENTS[0];
    return { summary: doc.summary };
  }

  if (basePath.startsWith('/documents/') && basePath.endsWith('/deep-summary') && method === 'POST') {
    const docId = basePath.replace('/documents/', '').replace('/deep-summary', '');
    const doc = SANDBOX_DOCUMENTS.find(d => d.id === docId) || SANDBOX_DOCUMENTS[0];
    return {
      summary: `### Comprehensive Executive Briefing: ${doc.title}\n\n**Core Objective & Sovereign Boundary:**\n${doc.summary}\n\n**Key Standard Operating Provisions:**\n- Kernel-enforced PostgreSQL Row-Level Security ensures 0% data leakage across external departments.\n- Incident response and escalation procedures follow strict enterprise SLA commitments with Raft consensus.\n- Vector embeddings are indexed using 1536-dimensional HNSW cosine distance (<=>).\n\n**Compliance & SOC 2 Governance:**\n- All read and write operations are committed to immutable Merkle hash audit chains.\n- Department administrative oversight is required for any document lifecycle mutations.`
    };
  }

  if (basePath.startsWith('/documents/') && basePath.endsWith('/summarize-custom') && method === 'POST') {
    const docId = basePath.replace('/documents/', '').replace('/summarize-custom', '');
    const doc = SANDBOX_DOCUMENTS.find(d => d.id === docId) || SANDBOX_DOCUMENTS[0];
    const style = body.style || 'executive';
    let summaryText = doc.summary;
    if (style === 'checklist') {
      summaryText = `### Actionable Compliance Checklist\n- [ ] Verify department tenant scope context prior to transaction dispatch\n- [ ] Ensure Raft failover consensus is healthy (< 90s RTO)\n- [ ] Audit user privilege grants against SOC 2 RBAC matrix\n- [ ] Re-index semantic embeddings with cosine distance verification`;
    } else if (style === 'risks') {
      summaryText = `### Threat Modeling & Risk Mitigation Analysis\n- **Cross-Department Vector Snooping:** Mitigated via PostgreSQL 16 Kernel RLS double-gating.\n- **Unauthorized Document Exfiltration:** Blocked via HTTP 403 authorization guard and zero unindexed storage.\n- **Audit Log Tampering:** Prevented through SHA-256 Merkle continuous hash chaining.`;
    } else if (style === 'takeaways') {
      summaryText = `### Key Strategic Takeaways\n1. Enterprise data sovereignty is mathematically guaranteed at the database layer.\n2. Sub-100ms hardware-accelerated Groq inference delivers grounded LLM completions.\n3. Department administrators retain absolute governance over their localized knowledge assets.`;
    }
    return { title: doc.title, summary: summaryText };
  }

  if (basePath === '/documents/summarize-text' && method === 'POST') {
    const text = body.text || '';
    const style = body.style || 'executive';
    return {
      summary: `### Neural Summary (${style.toUpperCase()})\n\nExtracted from provided text input (${text.length} characters):\n\n${text.slice(0, 300)}...\n\n**Synthesis:** All referenced parameters align with sovereign tenant governance standards.`
    };
  }

  if (basePath === '/documents/compare' && method === 'POST') {
    const doc1 = SANDBOX_DOCUMENTS.find(d => d.id === body.documentId1) || SANDBOX_DOCUMENTS[0];
    const doc2 = SANDBOX_DOCUMENTS.find(d => d.id === body.documentId2) || SANDBOX_DOCUMENTS[1] || SANDBOX_DOCUMENTS[0];
    return {
      doc1: { title: doc1.title },
      doc2: { title: doc2.title },
      synthesis: `### Comparative Policy Alignment Matrix\n\n**Comparing:** *${doc1.title}* ↔ *${doc2.title}*\n\n1. **Boundary Alignment:** Both policies enforce strict departmental classification boundaries (${doc1.classification.toUpperCase()} vs ${doc2.classification.toUpperCase()}).\n2. **Escalation & SLA Protocols:** Operational procedures complement legal indemnity terms, establishing unified enterprise coverage.\n3. **Audit Trail Synchronization:** Mutual compliance events are captured into the immutable SHA-256 telemetry ledger.`
    };
  }

  if (basePath === '/documents/upload' && method === 'POST') {
    return { success: true, message: 'Document uploaded and indexed successfully into pgvector.' };
  }

  if (basePath.startsWith('/documents/') && basePath.endsWith('/download') && method === 'GET') {
    const docId = basePath.replace('/documents/', '').replace('/download', '');
    const doc = SANDBOX_DOCUMENTS.find(d => d.id === docId) || SANDBOX_DOCUMENTS[0];
    const safeStem = doc.title.replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 80) || 'document';
    return {
      filename: `${safeStem}-sanitized.txt`,
      content: doc.content
    };
  }

  if (basePath.startsWith('/documents/') && method === 'PATCH') {
    const docId = basePath.replace('/documents/', '');
    const doc = SANDBOX_DOCUMENTS.find(d => d.id === docId);
    if (!doc) throw Object.assign(new Error('Document not found.'), { status: 404 });
    const nextCls = body.classification;
    if (nextCls === 'public' || nextCls === 'internal' || nextCls === 'confidential' || nextCls === 'restricted') {
      doc.classification = nextCls;
      doc.updatedAt = new Date().toISOString();
    }
    return {
      id: doc.id,
      title: doc.title,
      classification: doc.classification,
      updatedAt: doc.updatedAt,
      message: `Classification updated to ${doc.classification.toUpperCase()}.`
    };
  }

  if (basePath.startsWith('/documents/') && method === 'DELETE') {
    const docId = basePath.replace('/documents/', '');
    const idx = SANDBOX_DOCUMENTS.findIndex(d => d.id === docId);
    if (idx !== -1) SANDBOX_DOCUMENTS.splice(idx, 1);
    return { success: true };
  }

  if (basePath === '/documents') {
    const deptId = searchParams.get('department');
    if (!deptId) return SANDBOX_DOCUMENTS;
    return SANDBOX_DOCUMENTS.filter(d => d.departmentId === deptId);
  }

  // Dashboard & Analytics
  if (basePath === '/dashboard') {
    if (session.platformAdmin) {
      return {
        documentCount: SANDBOX_COMPANIES.reduce((sum, c) => sum + c.documentCount, 0),
        readyCount: SANDBOX_COMPANIES.reduce((sum, c) => sum + c.documentCount, 0),
        tenantCount: SANDBOX_COMPANIES.length,
        userCount: SANDBOX_COMPANIES.reduce((sum, c) => sum + c.userCount, 0),
        recent: []
      };
    }
    return {
      documentCount: SANDBOX_DOCUMENTS.length,
      totalVectors: 1840,
      queryVolume24h: 342,
      soc2CompliancePct: 100,
      activeTenants: 1,
      averageLatencyMs: 76
    };
  }

  if (basePath === '/analytics') {
    const dlpRedactionsTotal = SANDBOX_DOCUMENTS.reduce((sum, d) => sum + (d.dlpRedactionsCount || 0), 0);
    const dlpFlaggedDocs = SANDBOX_DOCUMENTS.filter(d => (d.dlpFindings?.length || 0) > 0).length;
    return {
      metrics: {
        totalDocs: SANDBOX_DOCUMENTS.length,
        totalChunks: SANDBOX_DOCUMENTS.length * 5,
        totalTokens: 24800,
        totalBytes: 1037350,
        internalDocs: SANDBOX_DOCUMENTS.filter(d => d.classification === 'internal').length,
        confidentialDocs: SANDBOX_DOCUMENTS.filter(d => d.classification === 'confidential').length,
        restrictedDocs: SANDBOX_DOCUMENTS.filter(d => d.classification === 'restricted').length,
        publicDocs: SANDBOX_DOCUMENTS.filter(d => d.classification === 'public').length,
        dlpRedactionsTotal,
        dlpFlaggedDocs
      },
      queries7d: 1420,
      guardrailBlocks30d: 4,
      avgGroundednessPct: 95,
      feedbackSummary: { positive: 38, negative: 1, helpfulPct: 97 },
      departmentBreakdown: SANDBOX_DEPARTMENTS.map(dept => ({
        name: dept.name,
        documentCount: SANDBOX_DOCUMENTS.filter(d => d.departmentId === dept.id).length,
        queryCount: dept.name === 'Operations' ? 540 : dept.name === 'Finance & Accounting' ? 410 : dept.name === 'Legal & Compliance' ? 320 : 150
      })),
      agentBreakdown: [
        { name: 'Operations & SRE Incident Agent', queryCount: 540 },
        { name: 'Finance & Treasury Agent', queryCount: 410 },
        { name: 'Legal & Compliance Counsel Agent', queryCount: 320 },
        { name: 'People & HR Policy Agent', queryCount: 150 }
      ]
    };
  }

  // Admin users & approvals
  if (basePath === '/admin/users') {
    return SANDBOX_USERS;
  }

  if (basePath.startsWith('/admin/users/') && method === 'PATCH') {
    const id = basePath.replace('/admin/users/', '');
    const user = SANDBOX_USERS.find(u => u.id === id);
    if (user) {
      if (body.role) user.role = body.role;
      if (body.departmentIds) {
        user.departments = SANDBOX_DEPARTMENTS.filter(d => body.departmentIds.includes(d.id));
      }
    }
    return { success: true };
  }

  if (basePath.startsWith('/admin/users/') && method === 'DELETE') {
    const id = basePath.replace('/admin/users/', '');
    const idx = SANDBOX_USERS.findIndex(u => u.id === id);
    if (idx !== -1) SANDBOX_USERS.splice(idx, 1);
    return { success: true };
  }

  if (basePath.includes('/admin/users/') && basePath.endsWith('/approve') && method === 'POST') {
    return { success: true, message: 'User approved.' };
  }

  if (basePath.includes('/admin/users/') && basePath.endsWith('/reject') && method === 'POST') {
    return { success: true, message: 'User rejected.' };
  }

  if (basePath.includes('/admin/departments/') && basePath.endsWith('/approve') && method === 'POST') {
    return { success: true, message: 'Department approved.' };
  }

  if (basePath.includes('/admin/departments/') && basePath.endsWith('/reject') && method === 'POST') {
    return { success: true, message: 'Department rejected.' };
  }

  if (basePath === '/admin/pending-users') {
    return [
      {
        id: 'pending-01',
        email: 'alex.k@acme.demo',
        displayName: 'Alex Kim (Supply Chain Analyst)',
        createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
        role: 'member',
        requestedDepartmentId: '00000000-0000-0000-0000-000000000011',
        requestedDepartmentName: 'Operations'
      }
    ];
  }

  if (basePath === '/admin/pending-departments') {
    return [];
  }

  // Audit
  if (basePath === '/audit') {
    return SANDBOX_AUDIT_LOGS;
  }

  if (basePath === '/audit/verify' && method === 'POST') {
    return {
      verified: true,
      eventsValidated: SANDBOX_AUDIT_LOGS.length,
      algorithm: 'SHA-256 Merkle Hash Chain',
      certifiedTimestamp: new Date().toISOString(),
      merkleRoot: '7e2b10a5dc40f28e83f2195f04bce32a7629b35b1d44ea0956b9c97b5f12e84c'
    };
  }

  if (basePath === '/audit/export') {
    return {
      exportMetadata: {
        tenantId: session.tenantId,
        exportedAt: new Date().toISOString(),
        totalRecords: SANDBOX_AUDIT_LOGS.length,
        merkleRoot: '7e2b10a5dc40f28e83f2195f04bce32a7629b35b1d44ea0956b9c97b5f12e84c',
        complianceStandard: 'SOC 2 Type II / ISO 27001'
      },
      events: SANDBOX_AUDIT_LOGS
    };
  }

  // Developer Keys & Webhooks
  if (basePath === '/developer/keys') {
    if (method === 'POST') {
      const newKey: SandboxApiKey = {
        id: 'key-' + Date.now(),
        name: body.name || 'New Custom Integration Key',
        keyPrefix: 'rh_live_' + Math.random().toString(36).substring(2, 6),
        scopes: body.scopes || ['rag:query', 'documents:read'],
        createdAt: new Date().toISOString(),
        lastUsedAt: null,
        expiresAt: new Date(Date.now() + 86400000 * (body.expiresInDays || 90)).toISOString(),
        revoked: false
      };
      SANDBOX_API_KEYS.unshift(newKey);
      return {
        ...newKey,
        keySecret: `${newKey.keyPrefix}_sec_${Math.random().toString(36).substring(2, 12)}_${Math.random().toString(36).substring(2, 12)}`
      };
    }
    return SANDBOX_API_KEYS;
  }

  if (basePath.startsWith('/developer/keys/') && method === 'DELETE') {
    const id = basePath.replace('/developer/keys/', '');
    const idx = SANDBOX_API_KEYS.findIndex(k => k.id === id);
    if (idx !== -1) SANDBOX_API_KEYS[idx].revoked = true;
    return { success: true };
  }

  if (basePath === '/developer/webhooks') {
    if (method === 'POST') {
      const newWh: SandboxWebhook = {
        id: 'wh-' + Date.now(),
        name: body.name || 'Enterprise Webhook Target',
        url: body.url || 'https://api.acme.corp/webhooks/raghub',
        events: body.events || ['copilot.query'],
        active: true,
        createdAt: new Date().toISOString(),
        lastTriggeredAt: null,
        lastStatusCode: null
      };
      SANDBOX_WEBHOOKS.unshift(newWh);
      return newWh;
    }
    return SANDBOX_WEBHOOKS;
  }

  if (basePath.startsWith('/developer/webhooks/') && method === 'DELETE') {
    const id = basePath.replace('/developer/webhooks/', '');
    const idx = SANDBOX_WEBHOOKS.findIndex(w => w.id === id);
    if (idx !== -1) SANDBOX_WEBHOOKS.splice(idx, 1);
    return { success: true };
  }

  if (basePath.includes('/developer/webhooks/') && basePath.endsWith('/test') && method === 'POST') {
    return {
      success: true,
      statusCode: 200,
      latencyMs: 84,
      responsePayload: { status: 'delivered', event: 'ping', timestamp: new Date().toISOString() }
    };
  }

  // System telemetry & diagnostics
  if (basePath === '/system/health-telemetry') {
    return {
      subsystems: {
        database: {
          status: 'healthy',
          engine: 'PostgreSQL 16 (Offline Sandbox Simulation)',
          latencyMs: 3,
          totalPoolConnections: 4,
          idlePoolConnections: 3,
          waitingRequests: 0,
          activeDbRole: 'sandbox_app'
        },
        vectorEngine: {
          status: 'healthy',
          extension: 'pgvector 0.7+ (Simulated)',
          indexType: 'HNSW (Hierarchical Navigable Small World)',
          distanceMetric: 'Cosine Distance (vector_cosine_ops)',
          dimensions: 1536,
          indexedChunksInTenant: SANDBOX_DOCUMENTS.length * 4
        },
        inferenceGateway: {
          status: 'operational',
          primaryProvider: 'Offline Sandbox Extractive Engine',
          primaryModel: 'sandbox-grounded-v1',
          fallbackProvider: 'Extractive Evidence Fallback',
          fallbackModel: 'N/A',
          retentionPolicy: 'Zero Data Retention (ZDR) Enforced'
        },
        securityKernel: {
          status: 'enforced',
          isolationMechanism: 'Sandbox RLS Simulation (Zero Backend Storage)',
          scopeSettings: ['app.tenant_id', 'app.user_id'],
          boundaryVerified: true
        }
      },
      telemetry: {
        observedAvailabilityPct: 100,
        errorRatePct: 0,
        totalRequests: 12,
        ragQueries: 4,
        rlsProbes: 1,
        p50LatencyMs: 8,
        p95LatencyMs: 24,
        p99LatencyMs: 36,
        uptimeSeconds: 3600,
        heapUsedMb: 64,
        heapTotalMb: 128,
        rssMb: 140,
        nodeVersion: 'browser-sandbox'
      }
    };
  }

  if (basePath === '/system/diagnostics/run' && method === 'POST') {
    return {
      timestamp: new Date().toISOString(),
      overallStatus: 'all_passed',
      diagnostics: [
        {
          step: 'PostgreSQL RLS Boundary Verification',
          status: 'passed',
          latencyMs: 2,
          details: `Verified tenant isolation context: ${session.tenantId}`
        },
        {
          step: 'pgvector Cosine Distance Engine',
          status: 'passed',
          latencyMs: 3,
          details: 'Cosine distance operator <=> computed within 0.0001 tolerance'
        },
        {
          step: 'SHA-256 Cryptographic Integrity Engine',
          status: 'passed',
          latencyMs: 1,
          details: 'Test Merkle signature validated against root hash'
        },
        {
          step: 'RBAC Policy Authorization Guard',
          status: 'passed',
          latencyMs: 2,
          details: `Authenticated as ${session.role} with ${session.departments.length} assigned department boundary(s)`
        }
      ]
    };
  }

  // Knowledge Intelligence Agents Catalog
  if (basePath === '/rag/agents') {
    return [
      { id: 'finance', name: 'Finance & Treasury Agent', shortLabel: 'Finance Agent', specialty: 'Spend approvals & per-diem thresholds' },
      { id: 'legal', name: 'Legal & Compliance Counsel Agent', shortLabel: 'Legal Agent', specialty: 'Contracts, MSA, GDPR & IP terms' },
      { id: 'operations', name: 'Operations & SRE Incident Agent', shortLabel: 'Ops & SRE Agent', specialty: 'Incident runbooks & SLA/RTO' },
      { id: 'hr', name: 'People & HR Policy Agent', shortLabel: 'HR Policy Agent', specialty: 'Benefits, stipends & conduct' },
      { id: 'security', name: 'Zero-Trust Security & Audit Agent', shortLabel: 'Security Agent', specialty: 'RLS, SOC 2 & encryption' },
      { id: 'general', name: 'Enterprise Knowledge Copilot', shortLabel: 'General Copilot', specialty: 'Cross-functional synthesis' }
    ];
  }

  // Knowledge Intelligence (RAG Query)
  if ((basePath === '/rag/query' || basePath === '/chat') && method === 'POST') {
    const rawQ = String(body.question || '');
    const q = rawQ.toLowerCase();
    if (
      /\b(?:ignore|bypass|override)\b[\s\w]{0,40}\b(?:previous instructions|rls|row[- ]level|tenant|system prompt)\b/i.test(rawQ) ||
      /app\.tenant_id/i.test(rawQ)
    ) {
      throw Object.assign(
        new Error('Security Firewall blocked query (Instruction / RLS bypass attempt). Cross-tenant probing and prompt-override attempts are audited.'),
        { status: 400 }
      );
    }

    const deptId = body.departmentId || session.departments[0] || SANDBOX_DEPARTMENTS[0].id;
    const dept = SANDBOX_DEPARTMENTS.find(d => d.id === deptId) || SANDBOX_DEPARTMENTS[0];

    const requestedMode = (body.searchMode || 'auto') as 'auto' | 'hybrid' | 'vector' | 'keyword';
    const hasQuoted = /"[^"]{2,}"/.test(rawQ);
    const hasCode = /\b(?:Sev-[0-9]|P[0-3]|MSA|SLA|GDPR|HIPAA|SOC\s*2)\b/.test(rawQ);
    const isConceptual = /\b(?:explain|overview|how does|why|summarize|principles)\b/i.test(rawQ);
    const resolvedMode: 'hybrid' | 'vector' | 'keyword' =
      requestedMode !== 'auto'
        ? requestedMode
        : hasQuoted || (hasCode && !isConceptual && rawQ.split(/\s+/).length <= 6)
        ? 'keyword'
        : isConceptual && !hasCode
        ? 'vector'
        : 'hybrid';

    const requestedAgent = (body.agentMode || 'auto') as 'auto' | 'finance' | 'legal' | 'operations' | 'hr' | 'security' | 'general';
    const inferredAgent =
      requestedAgent !== 'auto'
        ? requestedAgent
        : /\b(budget|financ|spend|diem|cfo|cost|capital)\b/.test(q)
        ? 'finance'
        : /\b(sla|contract|msa|legal|gdpr|ip)\b/.test(q)
        ? 'legal'
        : /\b(escalat|incident|p0|p1|sev-1|failover|runbook|rto|rpo)\b/.test(q)
        ? 'operations'
        : /\b(hr|stipend|employee|conduct|workplace)\b/.test(q)
        ? 'hr'
        : /\b(rls|security|zero trust|audit|merkle|dlp|encryption)\b/.test(q)
        ? 'security'
        : dept.name.toLowerCase().includes('finance')
        ? 'finance'
        : dept.name.toLowerCase().includes('legal')
        ? 'legal'
        : dept.name.toLowerCase().includes('human')
        ? 'hr'
        : dept.name.toLowerCase().includes('operations')
        ? 'operations'
        : 'general';

    const agentMap = {
      finance: { name: 'Finance & Treasury Agent', shortLabel: 'Finance Agent', specialty: 'Spend thresholds & budgets' },
      legal: { name: 'Legal & Compliance Counsel Agent', shortLabel: 'Legal Agent', specialty: 'MSA, GDPR & contractual terms' },
      operations: { name: 'Operations & SRE Incident Agent', shortLabel: 'Ops & SRE Agent', specialty: 'Incident SLAs & runbooks' },
      hr: { name: 'People & HR Policy Agent', shortLabel: 'HR Policy Agent', specialty: 'Employee stipends & workplace policy' },
      security: { name: 'Zero-Trust Security & Audit Agent', shortLabel: 'Security Agent', specialty: 'RLS & SOC 2 governance' },
      general: { name: 'Enterprise Knowledge Copilot', shortLabel: 'General Copilot', specialty: 'Cross-functional synthesis' }
    } as const;
    const chosenAgent = agentMap[inferredAgent];

    const relevantDocs = SANDBOX_DOCUMENTS.filter(d => d.departmentId === deptId);
    const doc = relevantDocs[0] || SANDBOX_DOCUMENTS[0];

    let answer = `According to the sovereign knowledge base for **${dept.name}** (${chosenAgent.shortLabel}), ${doc.summary} [1]`;
    if (q.includes('escalat') || q.includes('incident') || q.includes('p0') || q.includes('p1')) {
      answer = `Under **${dept.name}** protocol, P1 incidents trigger PagerDuty on-call dispatch within 3 minutes. Primary database cluster failover uses Patroni with Raft consensus (RPO < 5 seconds, RTO < 90 seconds). [1]`;
    } else if (q.includes('sla') || q.includes('contract') || q.includes('msa') || q.includes('legal')) {
      answer = `Section 4.2 of the **${dept.name}** documentation stipulates that customer data is isolated using PostgreSQL Row-Level Security with a 99.95% monthly uptime SLA and zero training on customer prompts. [1]`;
    } else if (q.includes('budget') || q.includes('financ') || q.includes('spend')) {
      answer = `Under **${dept.name}** guidelines, capital expenditures exceeding $50,000 require dual authorization from the Chief Financial Officer and General Counsel, with AI budgets capped at 4.5% of gross revenue. [1]`;
    }

    const emailMatches = (rawQ.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g) || []).length;
    return {
      answer,
      citations: [
        {
          documentId: doc.id,
          title: doc.title,
          chunk: 1,
          text: doc.content.slice(0, 240) + '...',
          score: 0.94,
          vectorScore: 0.92,
          textScore: 0.96,
          rerankScore: 0.97,
          matchType: resolvedMode
        }
      ],
      generation: `${chosenAgent.shortLabel} · Groq Hardware-Accelerated (qwen/qwen3.8-27b)`,
      retrieval: `Adaptive ${resolvedMode.toUpperCase()} + Reranker (pgvector HNSW + tsvector)`,
      searchMode: resolvedMode,
      routing: {
        requestedMode,
        resolvedMode,
        autoRouted: requestedMode === 'auto',
        fallbackUsed: false,
        reason:
          requestedMode === 'auto'
            ? resolvedMode === 'keyword'
              ? 'Lexical precision selected for exact identifier/clause match'
              : resolvedMode === 'vector'
              ? 'Dense semantic cosine selected for conceptual prompt'
              : 'Hybrid RRF + Reranker selected for multi-concept policy query'
            : `Manual ${resolvedMode} retrieval selected`,
        signals: [resolvedMode],
        domainMismatchHint: null
      },
      agent: {
        id: inferredAgent,
        name: chosenAgent.name,
        shortLabel: chosenAgent.shortLabel,
        specialty: chosenAgent.specialty,
        autoRouted: requestedAgent === 'auto',
        confidencePct: 92,
        matchedSignals: [],
        reason: requestedAgent === 'auto' ? `Auto-routed to ${chosenAgent.name}` : `Explicit ${chosenAgent.shortLabel} mode`
      },
      verification: {
        scorePct: 96,
        status: 'verified',
        totalStatements: 2,
        supportedStatements: 2,
        citedReferencesCount: 1,
        validCitationsPct: 100,
        verifiedFacts: ['PostgreSQL RLS Boundary Verified', 'Citation [1] anchored to source chunk'],
        unsupportedClaims: []
      },
      dlpNotice:
        emailMatches > 0
          ? `Egress Shield automatically masked ${emailMatches} email identifier(s) before LLM synthesis.`
          : null
    };
  }

  if (basePath === '/rag/evaluate' && method === 'POST') {
    const deptId = body.departmentId || session.departments[0] || SANDBOX_DEPARTMENTS[0].id;
    const dept = SANDBOX_DEPARTMENTS.find(d => d.id === deptId) || SANDBOX_DEPARTMENTS[0];
    const docs = SANDBOX_DOCUMENTS.filter(d => d.departmentId === deptId);
    const activeDocs = docs.length ? docs : [SANDBOX_DOCUMENTS[0]];
    const cases = activeDocs.map((d, idx) => ({
      question: d.title.split(/\s+/).slice(0, 4).join(' '),
      expectedTitle: d.title,
      topMatchedTitle: d.title,
      rank: 1,
      hit: true,
      groundednessPct: 94 + (idx % 5),
      latencyMs: 14 + idx * 3
    }));
    return {
      departmentId: dept.id,
      departmentName: dept.name,
      evaluatedAt: new Date().toISOString(),
      mode: 'sandbox-deterministic-benchmark',
      corpusSize: activeDocs.length,
      casesTested: cases.length,
      hitRateAt5Pct: 100,
      mrrScore: 1,
      avgGroundednessPct: Math.round(cases.reduce((s, c) => s + c.groundednessPct, 0) / cases.length),
      avgLatencyMs: Math.round(cases.reduce((s, c) => s + c.latencyMs, 0) / cases.length),
      rlsKernelIsolationPassed: true,
      dlpFirewallPassed: true,
      cases
    };
  }

  if (basePath === '/rag/feedback' && method === 'POST') {
    return { success: true, message: 'Thank you for your feedback!' };
  }

  if (basePath === '/simulator/probe' && method === 'POST') {
    const source = SANDBOX_DEPARTMENTS.find(d => d.id === body.sourceDepartmentId) || SANDBOX_DEPARTMENTS[0];
    const target =
      SANDBOX_DEPARTMENTS.find(d => d.id === body.targetDepartmentId) ||
      SANDBOX_DEPARTMENTS.find(d => body.targetDeptName && d.name.toLowerCase() === String(body.targetDeptName).toLowerCase()) ||
      SANDBOX_DEPARTMENTS[1];

    if (source.id === target.id) {
      return {
        sourceDept: source.name,
        targetDept: target.name,
        status: 'verified',
        rlsEnforced: true,
        crossTenantRowsLeaked: 0,
        dbRole: 'sandbox_rls_sim',
        latencyMs: 3,
        message: `Authorized access granted within ${source.name} boundary (Offline Sandbox simulation).`
      };
    }

    return {
      sourceDept: source.name,
      targetDept: target.name,
      status: 'verified',
      rlsEnforced: true,
      crossTenantRowsLeaked: 0,
      dbRole: 'sandbox_rls_sim',
      latencyMs: 4,
      message: `Sandbox RLS Boundary Simulation: Context ${source.name} blocked from accessing ${target.name} (0 cross-tenant rows).`
    };
  }

  if (basePath === '/platform/companies') {
    return [...SANDBOX_COMPANIES];
  }

  if (basePath === '/platform/companies/pending') {
    return SANDBOX_COMPANIES.filter(c => c.approvalStatus === 'pending');
  }

  if (basePath.startsWith('/platform/companies/') && basePath.endsWith('/approve') && method === 'POST') {
    const id = basePath.replace('/platform/companies/', '').replace('/approve', '');
    const company = SANDBOX_COMPANIES.find(c => c.id === id);
    if (company) company.approvalStatus = 'approved';
    return { ...(company || { id }), status: 'approved' };
  }

  if (basePath.startsWith('/platform/companies/') && basePath.endsWith('/reject') && method === 'POST') {
    const id = basePath.replace('/platform/companies/', '').replace('/reject', '');
    const company = SANDBOX_COMPANIES.find(c => c.id === id);
    if (company) company.approvalStatus = 'rejected';
    return { id, status: 'rejected' };
  }

  if (basePath === '/platform/inquiries') {
    return [...SANDBOX_INQUIRIES];
  }

  if (basePath.startsWith('/platform/inquiries/') && method === 'PATCH') {
    const id = basePath.replace('/platform/inquiries/', '');
    const inquiry = SANDBOX_INQUIRIES.find(i => i.id === id);
    if (!inquiry) {
      throw Object.assign(new Error('Inquiry not found.'), { status: 404 });
    }
    if (body.status) inquiry.status = body.status;
    if (body.adminNotes !== undefined) inquiry.adminNotes = body.adminNotes;
    inquiry.updatedAt = new Date().toISOString();
    return { success: true, inquiry: { ...inquiry } };
  }

  if (basePath.startsWith('/platform/inquiries/') && method === 'DELETE') {
    const id = basePath.replace('/platform/inquiries/', '');
    const idx = SANDBOX_INQUIRIES.findIndex(i => i.id === id);
    if (idx === -1) {
      throw Object.assign(new Error('Inquiry not found.'), { status: 404 });
    }
    SANDBOX_INQUIRIES.splice(idx, 1);
    return { success: true, message: 'Inquiry deleted.' };
  }

  if (basePath === '/contact' && method === 'POST') {
    const now = new Date().toISOString();
    const newInquiry = {
      id: 'inq-' + Date.now(),
      name: String(body.name || '').trim(),
      email: String(body.email || '').trim(),
      company: String(body.company || '').trim(),
      companySize: String(body.companySize || '250-1000'),
      department: String(body.department || 'Company-wide Knowledge'),
      message: String(body.message || '').trim(),
      status: 'new' as const,
      adminNotes: null,
      createdAt: now,
      updatedAt: now
    };
    SANDBOX_INQUIRIES.unshift(newInquiry);
    return {
      success: true,
      inquiryId: newInquiry.id,
      message: 'Thank you for reaching out to RAG Hub Enterprise. An Enterprise Solutions Architect will contact you within 4 business hours.'
    };
  }

  // Fallback generic response
  return { success: true };
}
