export type RequestedSearchMode = 'auto' | 'hybrid' | 'vector' | 'keyword';
export type ResolvedSearchMode = 'hybrid' | 'vector' | 'keyword';

export type AgentProfileId = 'auto' | 'finance' | 'legal' | 'operations' | 'hr' | 'security' | 'general';
export type ResolvedAgentId = Exclude<AgentProfileId, 'auto'>;

export interface AgentProfile {
  id: ResolvedAgentId;
  name: string;
  shortLabel: string;
  specialty: string;
  systemPrompt: string;
  domainKeywords: string[];
}

export interface AgentRoutingDecision {
  id: ResolvedAgentId;
  requestedMode: AgentProfileId;
  name: string;
  shortLabel: string;
  specialty: string;
  autoRouted: boolean;
  confidencePct: number;
  matchedSignals: string[];
  reason: string;
  domainMismatchHint: string | null;
  systemPrompt: string;
}

export interface RetrievalRoutingDecision {
  requestedMode: RequestedSearchMode;
  resolvedMode: ResolvedSearchMode;
  autoRouted: boolean;
  fallbackUsed: boolean;
  reason: string;
  signals: string[];
}

export const DOMAIN_AGENTS: Record<ResolvedAgentId, AgentProfile> = {
  finance: {
    id: 'finance',
    name: 'Finance & Treasury Agent',
    shortLabel: 'Finance Agent',
    specialty: 'Spend approvals, per-diem budgets, fiscal thresholds & capital allocation',
    systemPrompt:
      'You are an Enterprise Finance & Treasury RAG Agent. Answer strictly from supplied authorized department evidence. Present monetary caps, per-diem amounts, percentages, and VP/CFO approval hierarchies explicitly with exact numbers and bracket citations [1], [2]. Never estimate or invent unstated financial thresholds.',
    domainKeywords: [
      'budget', 'spend', 'expense', 'per diem', 'diem', 'meal', 'travel', 'hotel', 'flight', 'reimburse', 'reimbursement',
      'cfo', 'vp', 'finance', 'financial', 'capital', 'revenue', 'invoice', 'procurement', 'vendor', 'cost', 'pricing',
      'compensation', 'bonus', 'payroll', 'treasury', 'forecast', 'receipt', 'usd', '$'
    ]
  },
  legal: {
    id: 'legal',
    name: 'Legal & Compliance Counsel Agent',
    shortLabel: 'Legal Agent',
    specialty: 'Contracts, MSA terms, GDPR/CCPA/HIPAA obligations, IP & liability caps',
    systemPrompt:
      'You are an Enterprise Legal & Compliance Counsel RAG Agent. Answer strictly from supplied authorized department evidence. Highlight governing contractual clauses, statutory timelines, liability limits, IP ownership, and regulatory mandates precisely using bracket citations [1], [2]. Do not extrapolate legal obligations outside provided excerpts.',
    domainKeywords: [
      'legal', 'contract', 'msa', 'nda', 'sla', 'clause', 'liability', 'indemnity', 'indemnification', 'gdpr', 'ccpa',
      'hipaa', 'erasure', 'privacy', 'intellectual property', 'ip', 'ownership', 'dispute', 'counsel', 'compliance',
      'regulatory', 'agreement', 'terms', 'processor', 'breach', 'subpoena'
    ]
  },
  operations: {
    id: 'operations',
    name: 'Operations & SRE Incident Agent',
    shortLabel: 'Ops & SRE Agent',
    specialty: 'Incident runbooks, SLA/RTO/RPO timers, failover & escalation workflows',
    systemPrompt:
      'You are an Enterprise Operations & SRE Incident RAG Agent. Answer strictly from supplied authorized department evidence. Structure operational procedures clearly with exact severity levels, response SLAs, RTO/RPO targets, escalation bridges, and remediation sequences anchored by bracket citations [1], [2].',
    domainKeywords: [
      'incident', 'sev-1', 'sev 1', 'sev-2', 'sev1', 'p0', 'p1', 'outage', 'failover', 'runbook', 'escalation',
      'war room', 'pagerduty', 'sla', 'rto', 'rpo', 'patroni', 'raft', 'replica', 'downtime', 'remediation',
      'post-mortem', 'operations', 'infrastructure', 'on-call', 'sre', 'mttr'
    ]
  },
  hr: {
    id: 'hr',
    name: 'People & HR Policy Agent',
    shortLabel: 'HR Policy Agent',
    specialty: 'Employee benefits, remote stipends, workplace conduct & review cycles',
    systemPrompt:
      'You are an Enterprise People & HR Policy RAG Agent. Answer strictly from supplied authorized department evidence. Clarify employee eligibility criteria, review timelines, stipends, benefits, and workplace conduct standards accurately with bracket citations [1], [2], keeping an objective and respectful tone.',
    domainKeywords: [
      'hr', 'human resources', 'employee', 'stipend', 'remote', 'workplace', 'conduct', 'equal opportunity', 'eeo',
      'performance review', 'onboarding', 'benefits', 'leave', 'pto', 'vacation', 'hiring', 'manager', 'personnel'
    ]
  },
  security: {
    id: 'security',
    name: 'Zero-Trust Security & Audit Agent',
    shortLabel: 'Security Agent',
    specialty: 'RLS boundaries, encryption, SOC 2 controls, JIT access & audit telemetry',
    systemPrompt:
      'You are an Enterprise Zero-Trust Security & Audit RAG Agent. Answer strictly from supplied authorized department evidence. Reference database kernel Row-Level Security (RLS), non-superuser roles, encryption protocols, audit immutability, and JIT elevation controls accurately using bracket citations [1], [2].',
    domainKeywords: [
      'zero trust', 'security', 'rls', 'row-level security', 'pgvector', 'encryption', 'aes-256', 'mtls', 'x.509',
      'ssh', 'bastion', 'jit', 'soc 2', 'soc2', 'iso 27001', 'audit', 'merkle', 'hash chain', 'rbac', 'dlp',
      'pii', 'redaction', 'firewall', 'tenant isolation', 'vulnerability', 'jwt', 'token'
    ]
  },
  general: {
    id: 'general',
    name: 'Enterprise Knowledge Copilot',
    shortLabel: 'General Copilot',
    specialty: 'Balanced cross-functional retrieval synthesis across department corpus',
    systemPrompt:
      'You are a secure enterprise multi-tenant RAG assistant. Answer only from the supplied authorized department evidence. If evidence is insufficient, state that clearly. Never hallucinate or assume facts. Cite sources accurately using [1], [2].',
    domainKeywords: []
  }
};

function inferDepartmentDefaultAgent(departmentName?: string): ResolvedAgentId {
  const dept = (departmentName || '').toLowerCase();
  if (/financ|treasury|account|payroll|procure/.test(dept)) return 'finance';
  if (/legal|compliance|counsel|governance|risk/.test(dept)) return 'legal';
  if (/ops|operat|sre|infra|devops|engineer|platform/.test(dept)) return 'operations';
  if (/hr|human resource|people|talent/.test(dept)) return 'hr';
  if (/secur|infosec|cyber|audit/.test(dept)) return 'security';
  return 'general';
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesKeyword(lowerQuestion: string, keyword: string): boolean {
  if (keyword === '$') return /\$\d/.test(lowerQuestion);
  if (keyword.includes(' ') || keyword.includes('-')) return lowerQuestion.includes(keyword);
  return new RegExp(`\\b${escapeRegExp(keyword)}\\b`, 'i').test(lowerQuestion);
}

/**
 * Selects a specialized enterprise agent persona without ever loosening RBAC/RLS department boundaries.
 */
export function resolveDomainAgent(
  question: string,
  requestedMode: AgentProfileId = 'auto',
  activeDepartmentName?: string
): AgentRoutingDecision {
  const lower = question.toLowerCase();
  const deptAgent = inferDepartmentDefaultAgent(activeDepartmentName);

  if (requestedMode !== 'auto') {
    const chosen = DOMAIN_AGENTS[requestedMode] ?? DOMAIN_AGENTS.general;
    const signals = chosen.domainKeywords.filter(k => matchesKeyword(lower, k)).slice(0, 4);
    const mismatch =
      deptAgent !== 'general' &&
      requestedMode !== 'general' &&
      requestedMode !== 'security' &&
      requestedMode !== deptAgent &&
      activeDepartmentName
        ? `Manual ${chosen.shortLabel} active inside "${activeDepartmentName}" boundary (RLS remains strictly isolated).`
        : null;
    return {
      id: chosen.id,
      requestedMode,
      name: chosen.name,
      shortLabel: chosen.shortLabel,
      specialty: chosen.specialty,
      autoRouted: false,
      confidencePct: 100,
      matchedSignals: signals,
      reason: `User selected ${chosen.name} explicitly`,
      domainMismatchHint: mismatch,
      systemPrompt: chosen.systemPrompt
    };
  }

  const candidateIds: ResolvedAgentId[] = ['finance', 'legal', 'operations', 'hr', 'security'];
  const scored = candidateIds
    .map(id => {
      const profile = DOMAIN_AGENTS[id];
      const matched = profile.domainKeywords.filter(k => matchesKeyword(lower, k));
      return { id, score: matched.length, matched };
    })
    .sort((a, b) => b.score - a.score);

  const top = scored[0];
  let resolvedId: ResolvedAgentId = 'general';
  let reason = 'General query intent — routed to balanced Enterprise Knowledge Copilot';
  let matchedSignals: string[] = [];
  let confidencePct = 76;

  if (top && top.score >= 2) {
    resolvedId = top.id;
    matchedSignals = top.matched.slice(0, 4);
    confidencePct = Math.min(99, 82 + top.score * 4);
    reason = `Detected ${DOMAIN_AGENTS[top.id].shortLabel} signals (${matchedSignals.join(', ')})`;
  } else if (top && top.score === 1) {
    if (deptAgent !== 'general' && scored.find(s => s.id === deptAgent && s.score > 0)) {
      resolvedId = deptAgent;
      matchedSignals = top.matched;
      confidencePct = 90;
      reason = `Aligned with active "${activeDepartmentName}" department and term "${top.matched[0]}"`;
    } else {
      resolvedId = top.id;
      matchedSignals = top.matched;
      confidencePct = 84;
      reason = `Detected specialist domain term "${top.matched[0]}"`;
    }
  } else if (deptAgent !== 'general') {
    resolvedId = deptAgent;
    confidencePct = 88;
    reason = `Routed via active "${activeDepartmentName}" department boundary context`;
  }

  const profile = DOMAIN_AGENTS[resolvedId];
  const domainMismatchHint =
    deptAgent !== 'general' &&
    resolvedId !== 'general' &&
    resolvedId !== 'security' &&
    resolvedId !== deptAgent &&
    (top?.score ?? 0) >= 2 &&
    activeDepartmentName
      ? `Query intent aligns with ${profile.name}, while current scope is strictly bounded to "${activeDepartmentName}". Switch department or request access if needed — zero cross-department data is exposed.`
      : null;

  return {
    id: resolvedId,
    requestedMode: 'auto',
    name: profile.name,
    shortLabel: profile.shortLabel,
    specialty: profile.specialty,
    autoRouted: true,
    confidencePct,
    matchedSignals,
    reason,
    domainMismatchHint,
    systemPrompt: profile.systemPrompt
  };
}

/**
 * Classifies prompt complexity & lexical precision cues to select the optimal retrieval strategy.
 */
export function resolveRetrievalStrategy(
  question: string,
  requestedMode: RequestedSearchMode = 'auto'
): RetrievalRoutingDecision {
  if (requestedMode !== 'auto') {
    return {
      requestedMode,
      resolvedMode: requestedMode,
      autoRouted: false,
      fallbackUsed: false,
      reason: `Manual ${requestedMode} retrieval selected`,
      signals: []
    };
  }

  const trimmed = question.trim();
  const hasQuotedPhrase = /"[^"]{2,}"/.test(trimmed);
  const codeOrClauseMatches =
    trimmed.match(/\b(?:[A-Z]{2,}[0-9-]*|Sev-[0-9]|P[0-3]|Art\.?\s*\d+|Section\s+\d+(?:\.\d+)?|v\d+(?:\.\d+)?)\b/g) || [];
  const hasNumericLiteral = /(?:\$\d[\d,]*|\b\d+(?:\.\d+)?%|\b\d+\s*(?:days?|minutes?|hours?|seconds?|years?)\b)/i.test(trimmed);

  const tokens = (trimmed.toLowerCase().match(/[\p{L}\p{N}-]{2,}/gu) ?? []).filter(
    w => !['what', 'are', 'the', 'for', 'and', 'with', 'our', 'how', 'does', 'can', 'is', 'in', 'of', 'to', 'a', 'an'].includes(w)
  );
  const isConceptual =
    /\b(?:how does|how do|why|explain|overview|summary|summarize|philosophy|approach|principles|architecture|guidelines)\b/i.test(
      trimmed
    );
  const isMultiPart =
    /\b(?:and|vs|versus|compare|difference|both|thresholds?|approvals?)\b/i.test(trimmed) || tokens.length >= 6;

  // Exact quoted identifiers or compact specific acronym/clause lookup -> Lexical Precision (+ hybrid fallback in route)
  if (hasQuotedPhrase || (codeOrClauseMatches.length >= 1 && tokens.length <= 4 && !isConceptual)) {
    const signals = [...(hasQuotedPhrase ? ['exact-quote'] : []), ...codeOrClauseMatches.slice(0, 3)];
    return {
      requestedMode: 'auto',
      resolvedMode: 'keyword',
      autoRouted: true,
      fallbackUsed: false,
      reason: `Lexical precision selected for exact identifiers/clauses (${signals.join(', ')})`,
      signals
    };
  }

  // Broad conceptual/explanatory questions without numeric/code anchors -> Dense Semantic Cosine
  if (isConceptual && !hasNumericLiteral && codeOrClauseMatches.length === 0 && tokens.length <= 7) {
    return {
      requestedMode: 'auto',
      resolvedMode: 'vector',
      autoRouted: true,
      fallbackUsed: false,
      reason: 'Dense semantic cosine selected for conceptual / explanatory intent',
      signals: ['conceptual-intent']
    };
  }

  // Default enterprise gold standard: Hybrid RRF (Dense + Lexical) + Stage-2 Precision Reranker
  const hybridSignals: string[] = [];
  if (isMultiPart) hybridSignals.push('multi-term');
  if (hasNumericLiteral) hybridSignals.push('numeric-thresholds');
  if (codeOrClauseMatches.length > 0) hybridSignals.push(...codeOrClauseMatches.slice(0, 2));
  if (!hybridSignals.length) hybridSignals.push('balanced-enterprise-query');

  return {
    requestedMode: 'auto',
    resolvedMode: 'hybrid',
    autoRouted: true,
    fallbackUsed: false,
    reason: 'Hybrid RRF + Reranker selected for multi-concept / policy precision',
    signals: hybridSignals
  };
}

export interface RerankCandidate {
  text: string;
  chunk: number;
  documentId: string;
  title: string;
  score: number;
  vectorScore: number;
  textScore: number;
  matchType: string;
  rerankScore?: number;
}

/**
 * Second-stage deterministic precision reranker over top database candidates.
 * Combines base retriever score with query term coverage, exact phrase boost, numeric alignment, and domain focus.
 */
export function rerankCitations<T extends RerankCandidate>(
  question: string,
  candidates: T[],
  agentId: ResolvedAgentId = 'general',
  limit = 5
): Array<T & { rerankScore: number }> {
  if (!candidates.length) return [];

  const lowerQ = question.toLowerCase();
  const queryTerms = [
    ...new Set(
      (lowerQ.match(/[\p{L}\p{N}$%.-]{3,}/gu) ?? []).filter(
        t => !['what', 'are', 'the', 'for', 'and', 'with', 'our', 'how', 'does', 'that', 'this', 'from'].includes(t)
      )
    )
  ];
  const domainKeywords = DOMAIN_AGENTS[agentId]?.domainKeywords ?? [];

  const maxBaseScore = Math.max(0.0001, ...candidates.map(c => Number(c.score) || 0));

  const rescored = candidates.map((candidate, idx) => {
    const haystack = `${candidate.title}\n${candidate.text}`.toLowerCase();
    const baseNormalized = Math.min(1, (Number(candidate.score) || 0) / maxBaseScore);

    const matchedTerms = queryTerms.filter(t => haystack.includes(t)).length;
    const coverageScore = queryTerms.length > 0 ? matchedTerms / queryTerms.length : 0.5;

    const cleanPhrase = lowerQ.replace(/[^a-z0-9\s-]/g, '').trim();
    const bigrams: string[] = [];
    const words = cleanPhrase.split(/\s+/).filter(Boolean);
    for (let i = 0; i < words.length - 1; i++) {
      if (words[i].length > 2 && words[i + 1].length > 2) {
        bigrams.push(`${words[i]} ${words[i + 1]}`);
      }
    }
    const phraseHits = bigrams.filter(bg => haystack.includes(bg)).length;
    const phraseScore = bigrams.length > 0 ? phraseHits / bigrams.length : 0;

    const domainHits = domainKeywords.filter(k => matchesKeyword(haystack, k)).length;
    const domainScore = domainKeywords.length > 0 ? Math.min(1, domainHits / 4) : 0;

    const combined =
      baseNormalized * 0.55 + coverageScore * 0.25 + phraseScore * 0.12 + domainScore * 0.08 - idx * 0.002;
    const rerankScore = Math.round(Math.max(0, Math.min(1, combined)) * 1000) / 1000;

    return {
      ...candidate,
      rerankScore
    };
  });

  rescored.sort((a, b) => b.rerankScore - a.rerankScore);
  return rescored.slice(0, limit);
}
