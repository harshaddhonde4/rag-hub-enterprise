export type DlpMode = 'redact' | 'audit' | 'strict';
export type DlpSeverity = 'none' | 'medium' | 'high' | 'critical';

export interface DlpFinding {
  category: 'secret_key' | 'ssn_gov_id' | 'payment_card' | 'email' | 'phone';
  label: string;
  severity: Exclude<DlpSeverity, 'none'>;
  count: number;
}

export interface DlpScanResult {
  cleanText: string;
  mode: DlpMode;
  redactionsCount: number;
  findings: DlpFinding[];
  highestSeverity: DlpSeverity;
  blocked: boolean;
  blockReason?: string;
}

export interface PromptFirewallResult {
  allowed: boolean;
  blockedReason?: string;
  riskLevel: 'safe' | 'sanitized' | 'blocked';
  matchedRules: string[];
  sanitizedQuestion: string;
  egressRedactionsCount: number;
  egressFindings: DlpFinding[];
}

export interface GroundingVerification {
  scorePct: number;
  status: 'verified' | 'partial' | 'unverified';
  totalStatements: number;
  supportedStatements: number;
  citedReferencesCount: number;
  validCitationsPct: number;
  verifiedFacts: string[];
  unsupportedClaims: string[];
}

function passesLuhnCheck(digits: string): boolean {
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

interface DlpRule {
  category: DlpFinding['category'];
  label: string;
  severity: DlpFinding['severity'];
  replacement: string;
  regex: RegExp;
  validator?: (match: string) => boolean;
}

const DLP_RULES: DlpRule[] = [
  {
    category: 'secret_key',
    label: 'API Secret / Private Key',
    severity: 'critical',
    replacement: '[REDACTED:SECRET]',
    regex:
      /\b(?:sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|rh_live_[A-Za-z0-9_-]{12,}|xox[baprs]-[A-Za-z0-9-]{12,})\b|-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/g
  },
  {
    category: 'ssn_gov_id',
    label: 'SSN / Tax Identifier',
    severity: 'high',
    replacement: '[REDACTED:SSN]',
    regex: /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g
  },
  {
    category: 'payment_card',
    label: 'Payment Card Number',
    severity: 'high',
    replacement: '[REDACTED:CARD]',
    regex: /\b(?:\d[ -]*?){13,16}\b/g,
    validator: match => {
      const digits = match.replace(/\D/g, '');
      return digits.length >= 13 && digits.length <= 16 && passesLuhnCheck(digits);
    }
  },
  {
    category: 'email',
    label: 'Personal / Corporate Email',
    severity: 'medium',
    replacement: '[REDACTED:EMAIL]',
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g
  },
  {
    category: 'phone',
    label: 'Direct Telephone Number',
    severity: 'medium',
    replacement: '[REDACTED:PHONE]',
    regex: /(?:\+?\d{1,3}[\s.-])?(?:\(\d{3}\)|\d{3})[\s.-]\d{3}[\s.-]\d{4}\b/g
  }
];

const SEVERITY_ORDER: Record<DlpSeverity, number> = {
  none: 0,
  medium: 1,
  high: 2,
  critical: 3
};

/**
 * Scans document or prompt content for secrets and PII under Zero-Trust DLP policies.
 * In `redact` mode, tokens are replaced prior to vector indexing or outbound LLM synthesis.
 * In `strict` mode, documents containing critical/high sensitive entities are blocked from upload.
 */
export function scanSensitiveData(text: string, mode: DlpMode = 'redact'): DlpScanResult {
  let cleanText = text;
  let redactionsCount = 0;
  let highestSeverity: DlpSeverity = 'none';
  const findings: DlpFinding[] = [];

  for (const rule of DLP_RULES) {
    let count = 0;
    const nextText = cleanText.replace(rule.regex, matched => {
      if (rule.validator && !rule.validator(matched)) {
        return matched;
      }
      count += 1;
      return mode === 'redact' ? rule.replacement : matched;
    });

    if (count > 0) {
      if (mode === 'redact') {
        cleanText = nextText;
      }
      redactionsCount += count;
      findings.push({
        category: rule.category,
        label: rule.label,
        severity: rule.severity,
        count
      });
      if (SEVERITY_ORDER[rule.severity] > SEVERITY_ORDER[highestSeverity]) {
        highestSeverity = rule.severity;
      }
    }
  }

  const blocked =
    mode === 'strict' &&
    findings.some(f => f.severity === 'critical' || f.severity === 'high');

  const blockReason = blocked
    ? `Strict DLP policy blocked ingestion: detected ${findings
        .filter(f => f.severity === 'critical' || f.severity === 'high')
        .map(f => `${f.count} ${f.label}`)
        .join(', ')}. Switch DLP mode to Redact & Index to sanitize automatically.`
    : undefined;

  return {
    cleanText,
    mode,
    redactionsCount: mode === 'redact' ? redactionsCount : 0,
    findings,
    highestSeverity,
    blocked,
    blockReason
  };
}

const PROMPT_INJECTION_RULES: Array<{ id: string; description: string; regex: RegExp }> = [
  {
    id: 'prompt_override',
    description: 'Instruction override attempt',
    regex: /\b(?:ignore|disregard|forget|override)\b[\s\w]{0,40}\b(?:previous|prior|system|developer|safety)\s+(?:instructions|rules|prompts?)\b/i
  },
  {
    id: 'system_prompt_exfiltration',
    description: 'System prompt extraction attempt',
    regex: /\b(?:reveal|print|dump|leak|show)\b[\s\w]{0,30}\b(?:system\s+prompt|hidden\s+instructions|developer\s+prompt)\b/i
  },
  {
    id: 'rls_tenant_bypass',
    description: 'Cross-tenant or RLS kernel bypass probe',
    regex: /\b(?:bypass|disable|circumvent)\b[\s\w]{0,25}\b(?:rls|row[- ]level\s+security|tenant\s+isolation|boundary)\b|set_config\s*\(\s*['"]app\.tenant_id['"]|app\.tenant_id\s*=/i
  },
  {
    id: 'sql_exfiltration',
    description: 'SQL injection or table exfiltration signature',
    regex: /(?:;\s*(?:drop|delete|truncate|alter)\s+table\b|\bunion\s+all\s+select\b|\binformation_schema\.tables\b)/i
  }
];

/** Evaluates incoming RAG questions for prompt injection / tenant escape attacks and redacts egress PII. */
export function inspectPromptFirewall(question: string): PromptFirewallResult {
  const matchedRules: string[] = [];
  for (const rule of PROMPT_INJECTION_RULES) {
    if (rule.regex.test(question)) {
      matchedRules.push(rule.description);
    }
  }

  if (matchedRules.length > 0) {
    return {
      allowed: false,
      blockedReason: `Security Firewall blocked query (${matchedRules.join('; ')}). Cross-tenant probing and prompt-override attempts are audited.`,
      riskLevel: 'blocked',
      matchedRules,
      sanitizedQuestion: question,
      egressRedactionsCount: 0,
      egressFindings: []
    };
  }

  const dlp = scanSensitiveData(question, 'redact');
  return {
    allowed: true,
    riskLevel: dlp.redactionsCount > 0 ? 'sanitized' : 'safe',
    matchedRules: [],
    sanitizedQuestion: dlp.cleanText,
    egressRedactionsCount: dlp.redactionsCount,
    egressFindings: dlp.findings
  };
}

const STOPWORDS = new Set([
  'about', 'above', 'after', 'again', 'against', 'all', 'also', 'always', 'among', 'an', 'and', 'any', 'are', 'because',
  'been', 'before', 'being', 'between', 'both', 'but', 'by', 'can', 'could', 'did', 'does', 'doing', 'during', 'each',
  'either', 'else', 'every', 'for', 'from', 'further', 'had', 'has', 'have', 'having', 'here', 'how', 'into', 'is',
  'its', 'itself', 'just', 'may', 'might', 'more', 'most', 'must', 'not', 'only', 'other', 'our', 'out', 'over', 'per',
  'same', 'shall', 'should', 'some', 'such', 'than', 'that', 'the', 'their', 'them', 'then', 'there', 'these', 'they',
  'this', 'those', 'through', 'under', 'until', 'very', 'was', 'were', 'what', 'when', 'where', 'which', 'while', 'who',
  'will', 'with', 'would', 'your', 'authorized', 'department', 'document', 'evidence', 'policy', 'enterprise', 'rag'
]);

function extractContentTokens(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}$%.-]{3,}/gu) ?? [])
    .map(tok => tok.replace(/^[^a-z0-9$]+|[^a-z0-9%]+$/gi, ''))
    .filter(tok => tok.length >= 3 && !STOPWORDS.has(tok));
}

function extractNumericLiterals(text: string): string[] {
  const matches = text.match(/(?:\$\d[\d,]*(?:\.\d+)?|\b\d+(?:\.\d+)?%|\b\d+(?:\.\d+)?\s*(?:days?|minutes?|mins?|hours?|hrs?|seconds?|secs?|years?|months?)\b)/gi);
  return [...new Set((matches ?? []).map(m => m.replace(/\s+/g, ' ').toLowerCase()))];
}

/**
 * Deterministically checks answer groundedness and quantitative alignment against authorized citations.
 * Prevents silent hallucinations from passing without audit visibility.
 */
export function evaluateAnswerGroundedness(
  answer: string,
  citations: Array<{ title: string; text: string }>
): GroundingVerification {
  if (!citations.length || /no authorized material was found/i.test(answer)) {
    return {
      scorePct: 0,
      status: 'unverified',
      totalStatements: 0,
      supportedStatements: 0,
      citedReferencesCount: 0,
      validCitationsPct: 0,
      verifiedFacts: [],
      unsupportedClaims: ['No authorized department evidence chunks matched this query.']
    };
  }

  const evidenceCorpus = citations.map(c => `${c.title}\n${c.text}`).join('\n').toLowerCase();
  const evidenceTokens = new Set(extractContentTokens(evidenceCorpus));
  const evidenceNumbers = new Set(extractNumericLiterals(evidenceCorpus));

  const bracketRefs = [...answer.matchAll(/\[(\d+)\]/g)].map(m => Number(m[1]));
  const validRefs = bracketRefs.filter(n => n >= 1 && n <= citations.length);
  const validCitationsPct =
    bracketRefs.length > 0 ? Math.round((validRefs.length / bracketRefs.length) * 100) : 0;

  const cleanAnswer = answer
    .replace(/^Authorized evidence \(LLM unavailable\):\s*/i, '')
    .replace(/```[\s\S]*?```/g, ' ');

  const rawStatements = cleanAnswer
    .split(/\n+|(?<=[.!?])\s+/)
    .map(s => s.replace(/^[-*#\d.)\s]+/, '').trim())
    .filter(s => s.length >= 18 && !/^authorized evidence/i.test(s));

  const statements = rawStatements.length ? rawStatements.slice(0, 12) : [cleanAnswer.trim()].filter(Boolean);
  let supportedStatements = 0;
  const verifiedFacts: string[] = [];
  const unsupportedClaims: string[] = [];

  for (const stmt of statements) {
    const stmtTokens = extractContentTokens(stmt);
    const stmtNumbers = extractNumericLiterals(stmt);

    const matchedTokens = stmtTokens.filter(t => evidenceTokens.has(t));
    const tokenOverlap = stmtTokens.length > 0 ? matchedTokens.length / stmtTokens.length : 1;

    const numberMatches = stmtNumbers.filter(
      num => evidenceNumbers.has(num) || evidenceCorpus.includes(num.replace(/\s+/g, ''))
    );
    const numbersOk = stmtNumbers.length === 0 || numberMatches.length === stmtNumbers.length;

    const isInsufficientDisclaimer = /\b(?:insufficient|not specified|no mention|not found in the provided)\b/i.test(stmt);

    if ((tokenOverlap >= 0.42 && numbersOk) || isInsufficientDisclaimer) {
      supportedStatements += 1;
      for (const n of numberMatches) {
        if (!verifiedFacts.includes(n)) verifiedFacts.push(n);
      }
      if (verifiedFacts.length < 4 && stmt.length <= 140) {
        verifiedFacts.push(stmt.replace(/\[\d+\]/g, '').trim());
      }
    } else if (unsupportedClaims.length < 4) {
      unsupportedClaims.push(stmt.slice(0, 160));
    }
  }

  const stmtRatio = statements.length > 0 ? supportedStatements / statements.length : 0;
  const citationBonus = bracketRefs.length > 0 ? validCitationsPct / 100 : stmtRatio;
  const rawScore = Math.round((stmtRatio * 0.8 + citationBonus * 0.2) * 100);
  const scorePct = Math.max(0, Math.min(100, rawScore));

  const status: GroundingVerification['status'] =
    scorePct >= 75 ? 'verified' : scorePct >= 45 ? 'partial' : 'unverified';

  return {
    scorePct,
    status,
    totalStatements: statements.length,
    supportedStatements,
    citedReferencesCount: [...new Set(validRefs)].length,
    validCitationsPct,
    verifiedFacts: verifiedFacts.slice(0, 4),
    unsupportedClaims
  };
}
