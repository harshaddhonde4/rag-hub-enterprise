export type Role = 'tenant_admin' | 'department_admin' | 'member' | 'auditor';

export type PublicPageKey = 'platform' | 'solutions' | 'security' | 'pricing' | 'contact' | 'docs' | 'auth';
export type WorkspaceTabKey =
  | 'chat'
  | 'departments'
  | 'documents'
  | 'approvals'
  | 'audit'
  | 'analytics'
  | 'developers'
  | 'observability'
  | 'platform';

export type Department = { id: string; name: string; authorized?: boolean };

export type DlpFinding = {
  category: 'secret_key' | 'ssn_gov_id' | 'payment_card' | 'email' | 'phone';
  label: string;
  severity: 'medium' | 'high' | 'critical';
  count: number;
};

export type GroundingVerification = {
  scorePct: number;
  status: 'verified' | 'partial' | 'unverified';
  totalStatements: number;
  supportedStatements: number;
  citedReferencesCount: number;
  validCitationsPct: number;
  verifiedFacts: string[];
  unsupportedClaims: string[];
};

export type RagBenchmarkCase = {
  question: string;
  expectedTitle: string;
  topMatchedTitle: string | null;
  rank: number | null;
  hit: boolean;
  groundednessPct: number;
  latencyMs: number;
};

export type RagBenchmarkResult = {
  departmentId: string;
  departmentName: string;
  evaluatedAt: string;
  mode: string;
  corpusSize: number;
  casesTested: number;
  hitRateAt5Pct: number;
  mrrScore: number;
  avgGroundednessPct: number;
  avgLatencyMs: number;
  rlsKernelIsolationPassed: boolean;
  dlpFirewallPassed: boolean;
  cases: RagBenchmarkCase[];
};

export type DocumentItem = {
  id: string;
  title: string;
  summary?: string;
  mimeType?: string;
  departmentId: string;
  classification: 'public' | 'internal' | 'confidential' | 'restricted';
  status: 'processing' | 'ready';
  byteSize: string | number;
  updatedAt: string;
  dlpMode?: 'redact' | 'audit' | 'strict';
  dlpRedactionsCount?: number;
  dlpFindings?: DlpFinding[];
};

export type PendingUser = {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
  role: Role;
  requestedDepartmentId?: string;
  requestedDepartmentName?: string;
};

export type CompanyUser = {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  approvalStatus: 'approved' | 'rejected' | 'pending';
  approvedAt: string | null;
  createdAt: string;
  departments: Array<{ id: string; name: string }>;
};

export type DepartmentCatalogItem = {
  id: string;
  name: string;
  authorized: boolean;
};

export type PendingDepartment = {
  id: string;
  name: string;
  requestedByName: string;
  requestedByEmail: string;
  createdAt: string;
};

export type AuditEvent = {
  id?: string | number;
  action: string;
  entityType: string;
  entityId?: string;
  actorId?: string | null;
  prevHash?: string | null;
  cryptoHash?: string;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export type PlatformCompany = {
  id: string;
  name: string;
  slug: string;
  approvalStatus: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  userCount: number;
  departmentCount: number;
  documentCount: number;
};

export type ContactInquiry = {
  id: string;
  name: string;
  email: string;
  company: string;
  companySize?: string;
  department?: string;
  message: string;
  status: 'new' | 'in_review' | 'contacted' | 'archived';
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
};

export type SearchMode = 'auto' | 'hybrid' | 'vector' | 'keyword';
export type AgentMode = 'auto' | 'finance' | 'legal' | 'operations' | 'hr' | 'security' | 'general';

export type RoutedAgentInfo = {
  id: Exclude<AgentMode, 'auto'>;
  name: string;
  shortLabel: string;
  specialty: string;
  autoRouted: boolean;
  confidencePct: number;
  matchedSignals: string[];
  reason: string;
};

export type RetrievalRoutingInfo = {
  requestedMode: SearchMode;
  resolvedMode: 'hybrid' | 'vector' | 'keyword';
  autoRouted: boolean;
  fallbackUsed: boolean;
  reason: string;
  signals: string[];
  domainMismatchHint?: string | null;
};

export type Citation = {
  text: string;
  chunk: number;
  documentId: string;
  title: string;
  score: number;
  vectorScore?: number;
  textScore?: number;
  rerankScore?: number;
  matchType?: string;
};

export type ChatMessage = {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  citations?: Citation[];
  generation?: string;
  retrieval?: string;
  searchMode?: SearchMode;
  routing?: RetrievalRoutingInfo;
  agent?: RoutedAgentInfo;
  verification?: GroundingVerification;
  dlpNotice?: string | null;
  departmentName?: string;
  timestamp: string;
  createdAtIso?: string;
  feedback?: 'positive' | 'negative';
};

export type ApiKeyItem = {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
  revoked: boolean;
};

export type WebhookItem = {
  id: string;
  name: string;
  url: string;
  events: string[];
  active: boolean;
  createdAt: string;
  lastTriggeredAt: string | null;
  lastStatusCode: number | null;
};

export type UserProfile = {
  userId: string;
  tenantId: string;
  email: string;
  displayName?: string;
  role: Role;
  departments: string[];
  departmentDetails?: Array<{ id: string; name: string }>;
  companyName?: string;
  companySlug?: string;
  platformAdmin?: boolean;
};

export type ProbeResult = {
  sourceDept: string;
  targetDept: string;
  status: 'verified' | 'failed';
  rlsEnforced?: boolean;
  crossTenantRowsLeaked?: number;
  dbRole?: string;
  latencyMs?: number;
  message: string;
};

export type AuditVerifyResult = {
  verified: boolean;
  integrityStatus?: string;
  eventsValidated: number;
  brokenAtEventId?: string | null;
  algorithm: string;
  certifiedTimestamp: string;
  merkleRoot: string;
};

export type DiagnosticStep = {
  step: string;
  status: 'passed' | 'warning' | 'failed';
  latencyMs: number;
  details: string;
};
