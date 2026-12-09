import type { AuditEvent, ChatMessage } from '../types/domain';

export function formatBytes(bytes: number | string): string {
  const n = Number(bytes);
  if (!n || isNaN(n)) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export const normalizeSlugInput = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+/, '');

export const toSlug = (value: string) =>
  normalizeSlugInput(value).replace(/-+$/, '');

/** Neutralizes spreadsheet formula injection (CWE-1236) in CSV cells. */
export function sanitizeCsvCell(raw: unknown): string {
  const str = String(raw ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildAuditCsv(events: AuditEvent[]): string {
  const headers = ['Timestamp', 'Action', 'EntityType', 'ActorId', 'Hash', 'Metadata'];
  const rows = events.map(l => [
    sanitizeCsvCell(new Date(l.createdAt).toISOString()),
    sanitizeCsvCell(l.action),
    sanitizeCsvCell(l.entityType),
    sanitizeCsvCell(l.actorId || ''),
    sanitizeCsvCell(l.cryptoHash || ''),
    sanitizeCsvCell(JSON.stringify(l.metadata || {}))
  ]);
  return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
}

export function buildAnswerMarkdown(msg: ChatMessage, companyName: string, departmentName: string): string {
  const formattedTime = msg.createdAtIso ? new Date(msg.createdAtIso).toISOString() : msg.timestamp;
  let md = `# RAG Hub Intelligence Briefing\n\n`;
  md += `- **Organization:** ${companyName}\n`;
  md += `- **Department Scope:** ${departmentName}\n`;
  md += `- **Timestamp:** ${formattedTime}\n`;
  md += `- **Security Model:** PostgreSQL Row-Level Security (1536-d pgvector)\n\n`;
  md += `## Formulated Intelligence\n\n${msg.text}\n\n`;
  if (msg.citations && msg.citations.length > 0) {
    md += `## Verified In-Boundary Citations (${msg.citations.length})\n\n`;
    msg.citations.forEach((c, idx) => {
      md += `### [${idx + 1}] ${c.title} (Chunk #${c.chunk + 1})\n`;
      md += `- **Relevance Score:** ${(c.score * 100).toFixed(1)}%\n`;
      md += `- **Evidence:**\n> ${c.text.replace(/\n/g, '\n> ')}\n\n`;
    });
  }
  return md;
}

export function buildChatTranscriptMarkdown(
  messages: ChatMessage[],
  companyName: string,
  departmentName: string
): string {
  const lines = [
    `# RAG Hub Knowledge Inquiry Transcript`,
    `**Tenant:** ${companyName}`,
    `**Department:** ${departmentName}`,
    `**Export Timestamp:** ${new Date().toISOString()}`,
    `---\n`
  ];

  messages.forEach(m => {
    lines.push(`### ${m.sender === 'user' ? 'User Question' : 'Grounded Assistant Response'} (${m.timestamp})`);
    lines.push(m.text);
    if (m.citations && m.citations.length > 0) {
      lines.push(`\n**Verified Evidence Sources:**`);
      m.citations.forEach((c, idx) => {
        lines.push(`- [${idx + 1}] **${c.title}** (relevance: ${Math.round(c.score * 100)}%)`);
      });
    }
    lines.push(`\n---\n`);
  });

  return lines.join('\n');
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
