import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { authenticate, hasDepartmentAccess, requireCapability } from '../auth.js';
import { audit, inTenantTransaction } from '../db.js';
import {
  compareDocuments,
  embed,
  estimateTokens,
  extractText,
  generateCustomSummary,
  generateDeepSummary,
  localEmbedding,
  recursiveChunk,
  sha256,
  summarizeDocument,
  type SummaryStyle
} from '../ingestion.js';
import { sanitizeFilename } from '../security.js';
import { scanSensitiveData } from '../guardrails.js';
import { dispatchTenantWebhooks, getAuthorizedDocumentWithText } from '../services/documents.js';
import { rateLimit } from '../security.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: 1 } });
const vector = (values: number[]) => `[${values.join(',')}]`;

export const documentsRouter = Router();

documentsRouter.get('/documents', authenticate, requireCapability('documents:read', 'documents:read'), async (req, res, next) => {
  try {
    const departmentId = z.string().uuid().optional().parse(req.query.department);
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
    const offset = Math.max(0, Number(req.query.offset) || 0);

    if (departmentId && !hasDepartmentAccess(req.session!, departmentId)) {
      return res.status(403).json({ error: 'Department boundary denied' });
    }

    const rows = await inTenantTransaction(req.session!, async client => {
      const isTenantAdmin = req.session!.role === 'tenant_admin';
      const userDepts = req.session!.departments || [];
      if (!isTenantAdmin && !userDepts.length) return [];

      if (!isTenantAdmin) {
        if (departmentId) {
          return (
            await client.query(
              `SELECT id, title, summary, mime_type AS "mimeType", department_id AS "departmentId",
                      classification, status, updated_at AS "updatedAt", byte_size AS "byteSize",
                      dlp_mode AS "dlpMode", dlp_redactions_count AS "dlpRedactionsCount",
                      dlp_findings AS "dlpFindings"
               FROM documents
               WHERE tenant_id = $1 AND department_id = $2
               ORDER BY updated_at DESC LIMIT $3 OFFSET $4`,
              [req.session!.tenantId, departmentId, limit, offset]
            )
          ).rows;
        }
        return (
          await client.query(
            `SELECT id, title, summary, mime_type AS "mimeType", department_id AS "departmentId",
                    classification, status, updated_at AS "updatedAt", byte_size AS "byteSize",
                    dlp_mode AS "dlpMode", dlp_redactions_count AS "dlpRedactionsCount",
                    dlp_findings AS "dlpFindings"
             FROM documents
             WHERE tenant_id = $1 AND department_id = ANY($2::uuid[])
             ORDER BY updated_at DESC LIMIT $3 OFFSET $4`,
            [req.session!.tenantId, userDepts, limit, offset]
          )
        ).rows;
      }

      return (
        await client.query(
          `SELECT id, title, summary, mime_type AS "mimeType", department_id AS "departmentId",
                  classification, status, updated_at AS "updatedAt", byte_size AS "byteSize",
                  dlp_mode AS "dlpMode", dlp_redactions_count AS "dlpRedactionsCount",
                  dlp_findings AS "dlpFindings"
           FROM documents
           WHERE tenant_id = $1 AND ($2::uuid IS NULL OR department_id = $2)
           ORDER BY updated_at DESC LIMIT $3 OFFSET $4`,
          [req.session!.tenantId, departmentId ?? null, limit, offset]
        )
      ).rows;
    });
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

documentsRouter.get(
  '/documents/:documentId/references',
  authenticate,
  requireCapability('documents:read', 'documents:read'),
  async (req, res, next) => {
    try {
      const documentId = z.string().uuid().parse(req.params.documentId);
      const references = await inTenantTransaction(req.session!, async client => {
        const document = await client.query<{ department_id: string; title: string }>(
          'SELECT department_id, title FROM documents WHERE id = $1 AND tenant_id = $2',
          [documentId, req.session!.tenantId]
        );
        if (!document.rowCount) throw Object.assign(new Error('Document not found.'), { status: 404 });
        if (!hasDepartmentAccess(req.session!, document.rows[0].department_id)) {
          throw Object.assign(new Error('Department boundary denied'), { status: 403 });
        }
        const chunks = await client.query(
          'SELECT chunk_index AS "chunk", content AS text, token_count AS "tokenCount" FROM document_chunks WHERE document_id = $1 AND tenant_id = $2 ORDER BY chunk_index',
          [documentId, req.session!.tenantId]
        );
        return { title: document.rows[0].title, chunks: chunks.rows };
      });
      res.json(references);
    } catch (error) {
      next(error);
    }
  }
);

documentsRouter.post(
  '/documents/:documentId/summary',
  rateLimit('doc-summary', 30, 60_000),
  authenticate,
  requireCapability('documents:analyze'),
  async (req, res, next) => {
    try {
      const documentId = z.string().uuid().parse(req.params.documentId);
      const doc = await inTenantTransaction(req.session!, client =>
        getAuthorizedDocumentWithText(client, req.session!, documentId)
      );
      const summary = await summarizeDocument(doc.title, doc.text, doc.chunkCount);
      await inTenantTransaction(req.session!, async client => {
        await client.query('UPDATE documents SET summary = $1, updated_at = now() WHERE id = $2 AND tenant_id = $3', [
          summary,
          documentId,
          req.session!.tenantId
        ]);
        await audit(client, req.session!, 'document.summarized', 'document', documentId);
      });
      res.json({ documentId, summary });
    } catch (error) {
      next(error);
    }
  }
);

documentsRouter.post(
  '/documents/:documentId/deep-summary',
  rateLimit('doc-summary', 30, 60_000),
  authenticate,
  requireCapability('documents:analyze'),
  async (req, res, next) => {
    try {
      const documentId = z.string().uuid().parse(req.params.documentId);
      const doc = await inTenantTransaction(req.session!, client =>
        getAuthorizedDocumentWithText(client, req.session!, documentId)
      );
      const deepSummary = await generateDeepSummary(doc.title, doc.text);
      await inTenantTransaction(req.session!, async client => {
        await client.query('UPDATE documents SET summary = $1, updated_at = now() WHERE id = $2 AND tenant_id = $3', [
          deepSummary,
          documentId,
          req.session!.tenantId
        ]);
        await audit(client, req.session!, 'document.deep_summarized', 'document', documentId);
      });
      res.json({ documentId, summary: deepSummary });
    } catch (error) {
      next(error);
    }
  }
);

documentsRouter.post(
  '/documents/:documentId/summarize-custom',
  rateLimit('doc-summary', 30, 60_000),
  authenticate,
  requireCapability('documents:analyze'),
  async (req, res, next) => {
    try {
      const documentId = z.string().uuid().parse(req.params.documentId);
      const body = z.object({ style: z.enum(['executive', 'checklist', 'risks', 'takeaways']).default('executive') }).parse(req.body);
      const doc = await inTenantTransaction(req.session!, client =>
        getAuthorizedDocumentWithText(client, req.session!, documentId)
      );
      const summary = await generateCustomSummary(doc.title, doc.text, body.style as SummaryStyle);
      await inTenantTransaction(req.session!, client =>
        audit(client, req.session!, 'document.custom_summarized', 'document', documentId, { style: body.style })
      );
      res.json({ documentId, title: doc.title, style: body.style, summary });
    } catch (error) {
      next(error);
    }
  }
);

documentsRouter.post(
  '/documents/summarize-text',
  authenticate,
  requireCapability('documents:analyze'),
  rateLimit('summarize-text', 20, 60_000),
  async (req, res, next) => {
    try {
      const body = z
        .object({
          text: z.string().min(20).max(50_000),
          title: z.string().min(2).max(160).optional(),
          style: z.enum(['executive', 'checklist', 'risks', 'takeaways']).default('executive')
        })
        .parse(req.body);

      const title = body.title || 'Ad-Hoc Knowledge Resource';
      const summary = await generateCustomSummary(title, body.text, body.style as SummaryStyle);
      await inTenantTransaction(req.session!, client =>
        audit(client, req.session!, 'resource.summarized', 'resource', 'ad-hoc', { style: body.style, title })
      );
      res.json({ title, style: body.style, summary });
    } catch (error) {
      next(error);
    }
  }
);

documentsRouter.post(
  '/documents/compare',
  rateLimit('doc-compare', 20, 60_000),
  authenticate,
  requireCapability('documents:analyze'),
  async (req, res, next) => {
    try {
      const body = z.object({ documentId1: z.string().uuid(), documentId2: z.string().uuid() }).parse(req.body);
      const docs = await inTenantTransaction(req.session!, async client => {
        const d1 = await getAuthorizedDocumentWithText(client, req.session!, body.documentId1);
        const d2 = await getAuthorizedDocumentWithText(client, req.session!, body.documentId2);
        return { d1, d2 };
      });
      const synthesis = await compareDocuments(docs.d1, docs.d2);
      await inTenantTransaction(req.session!, client =>
        audit(client, req.session!, 'documents.compared', 'documents', body.documentId1, { documentId2: body.documentId2 })
      );
      res.json({
        doc1: { id: docs.d1.id, title: docs.d1.title },
        doc2: { id: docs.d2.id, title: docs.d2.title },
        synthesis
      });
    } catch (error) {
      next(error);
    }
  }
);

documentsRouter.post(
  '/documents/upload',
  authenticate,
  requireCapability('documents:write', 'documents:write'),
  rateLimit('upload', 30, 60 * 60_000),
  upload.single('file'),
  async (req, res, next) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'A document file is required.' });
      const fields = z
        .object({
          departmentId: z.string().uuid(),
          classification: z.enum(['public', 'internal', 'confidential', 'restricted']).default('internal'),
          dlpMode: z.enum(['redact', 'audit', 'strict']).default('redact')
        })
        .parse(req.body);

      if (!hasDepartmentAccess(req.session!, fields.departmentId)) {
        return res.status(403).json({ error: 'Department boundary denied' });
      }

      const safeTitle = sanitizeFilename(req.file.originalname);
      const rawText = await extractText(req.file);
      const dlp = scanSensitiveData(rawText, fields.dlpMode);
      if (dlp.blocked) {
        await inTenantTransaction(req.session!, client =>
          audit(client, req.session!, 'security.dlp_upload_blocked', 'department', fields.departmentId, {
            title: safeTitle,
            dlpMode: fields.dlpMode,
            findings: dlp.findings
          })
        );
        return res.status(422).json({ error: dlp.blockReason, dlpFindings: dlp.findings });
      }

      const text = dlp.cleanText;
      const contentHash = sha256(req.file.buffer);
      const chunks = recursiveChunk(text);
      if (!chunks.length) return res.status(422).json({ error: 'No usable chunks were generated.' });

      const embeddings = await embed(chunks);
      const summary = await summarizeDocument(safeTitle, text, chunks.length);

      const doc = await inTenantTransaction(req.session!, async client => {
        const deptCheck = await client.query(
          "SELECT id FROM departments WHERE id = $1 AND tenant_id = $2 AND approval_status = 'approved'",
          [fields.departmentId, req.session!.tenantId]
        );
        if (!deptCheck.rowCount) {
          throw Object.assign(new Error('Target department not found or not approved for this organization.'), { status: 404 });
        }

        const inserted = await client.query<{ id: string }>(
          `INSERT INTO documents (tenant_id, department_id, title, summary, content_hash, mime_type, byte_size, classification, status, created_by, dlp_mode, dlp_redactions_count, dlp_findings)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'processing',$9,$10,$11,$12::jsonb)
           ON CONFLICT (tenant_id, department_id, content_hash) DO NOTHING
           RETURNING id`,
          [
            req.session!.tenantId,
            fields.departmentId,
            safeTitle,
            summary,
            contentHash,
            req.file!.mimetype,
            req.file!.size,
            fields.classification,
            req.session!.userId,
            fields.dlpMode,
            dlp.redactionsCount,
            JSON.stringify(dlp.findings)
          ]
        );
        const id = inserted.rows[0]?.id;
        if (!id) throw Object.assign(new Error('This exact document already exists in the selected department.'), { status: 409 });

        const chunkTokens = chunks.map(c => estimateTokens(c));
        const chunkHashes = chunks.map(c => sha256(c));
        const chunkMetadata = chunks.map(() =>
          JSON.stringify({
            filename: safeTitle,
            ingestion: 'recursive-overlap-v1',
            vectorMode: embeddings ? 'provider-embedding' : 'local-hash-fallback',
            dlpMode: fields.dlpMode,
            dlpRedactionsCount: dlp.redactionsCount
          })
        );
        const chunkEmbeddings = chunks.map((chunk, i) => vector(embeddings ? embeddings[i] : localEmbedding(chunk)));
        const chunkIndices = chunks.map((_, i) => i);

        await client.query(
          `INSERT INTO document_chunks (document_id, tenant_id, department_id, content, token_count, content_hash, metadata, embedding, chunk_index)
           SELECT $1, $2, $3, u.content, u.token_count, u.content_hash, u.metadata::jsonb, u.embedding::vector, u.chunk_index
           FROM UNNEST($4::text[], $5::int[], $6::text[], $7::text[], $8::text[], $9::int[])
             AS u(content, token_count, content_hash, metadata, embedding, chunk_index)`,
          [id, req.session!.tenantId, fields.departmentId, chunks, chunkTokens, chunkHashes, chunkMetadata, chunkEmbeddings, chunkIndices]
        );

        await client.query("UPDATE documents SET status = 'ready', updated_at = now() WHERE id = $1", [id]);
        await audit(client, req.session!, 'document.ingested', 'document', id, {
          title: safeTitle,
          chunks: chunks.length,
          embeddingProvider: embeddings ? 'openai' : 'local-hash-fallback',
          dlpMode: fields.dlpMode,
          dlpRedactionsCount: dlp.redactionsCount,
          dlpFindingsCount: dlp.findings.length
        });
        return {
          id,
          chunks: chunks.length,
          embeddings: Boolean(embeddings),
          dlpMode: fields.dlpMode,
          dlpRedactionsCount: dlp.redactionsCount,
          dlpFindings: dlp.findings
        };
      });

      void dispatchTenantWebhooks(req.session!.tenantId, 'document.indexed', {
        documentId: doc.id,
        title: safeTitle,
        departmentId: fields.departmentId,
        chunks: doc.chunks,
        dlpMode: doc.dlpMode,
        dlpRedactionsCount: doc.dlpRedactionsCount
      });

      const dlpSuffix =
        doc.dlpRedactionsCount > 0
          ? ` (${doc.dlpRedactionsCount} sensitive items redacted via Zero-Trust DLP).`
          : dlp.findings.length > 0
          ? ` (${dlp.findings.reduce((s, f) => s + f.count, 0)} sensitive entities audited).`
          : ' (DLP clean).';
      res.status(201).json({ ...doc, message: `Ingested ${doc.chunks} boundary-aware chunks${dlpSuffix}` });
    } catch (error) {
      next(error);
    }
  }
);

documentsRouter.patch(
  '/documents/:documentId',
  authenticate,
  requireCapability('documents:write', 'documents:write'),
  async (req, res, next) => {
    try {
      const documentId = z.string().uuid().parse(req.params.documentId);
      const body = z
        .object({
          classification: z.enum(['public', 'internal', 'confidential', 'restricted'])
        })
        .parse(req.body);

      const updated = await inTenantTransaction(req.session!, async client => {
        const doc = await client.query<{ id: string; title: string; department_id: string; classification: string }>(
          'SELECT id, title, department_id, classification FROM documents WHERE id = $1 AND tenant_id = $2',
          [documentId, req.session!.tenantId]
        );
        if (!doc.rowCount) throw Object.assign(new Error('Document not found.'), { status: 404 });
        if (!hasDepartmentAccess(req.session!, doc.rows[0].department_id)) {
          throw Object.assign(new Error('Department boundary denied'), { status: 403 });
        }
        const previousClassification = doc.rows[0].classification;
        const result = await client.query<{ id: string; title: string; classification: string; updatedAt: string }>(
          `UPDATE documents
           SET classification = $1, updated_at = now()
           WHERE id = $2 AND tenant_id = $3
           RETURNING id, title, classification, updated_at AS "updatedAt"`,
          [body.classification, documentId, req.session!.tenantId]
        );
        await audit(client, req.session!, 'document.updated', 'document', documentId, {
          title: doc.rows[0].title,
          previousClassification,
          classification: body.classification
        });
        return result.rows[0];
      });

      res.json({ ...updated, message: `Classification updated to ${updated.classification.toUpperCase()}.` });
    } catch (error) {
      next(error);
    }
  }
);

documentsRouter.get(
  '/documents/:documentId/download',
  authenticate,
  requireCapability('documents:read', 'documents:read'),
  async (req, res, next) => {
    try {
      const documentId = z.string().uuid().parse(req.params.documentId);
      const doc = await inTenantTransaction(req.session!, async client => {
        const loaded = await getAuthorizedDocumentWithText(client, req.session!, documentId);
        await audit(client, req.session!, 'document.downloaded', 'document', documentId, {
          title: loaded.title,
          chunks: loaded.chunkCount
        });
        return loaded;
      });
      const safeStem = sanitizeFilename(doc.title)
        .replace(/\.[^.]+$/, '')
        .replace(/[^A-Za-z0-9._-]+/g, '-')
        .slice(0, 80) || 'document';
      const filename = `${safeStem}-sanitized.txt`;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(doc.text);
    } catch (error) {
      next(error);
    }
  }
);

documentsRouter.delete(
  '/documents/:documentId',
  authenticate,
  requireCapability('documents:delete', 'documents:write'),
  async (req, res, next) => {
    try {
      const documentId = z.string().uuid().parse(req.params.documentId);
      await inTenantTransaction(req.session!, async client => {
        const doc = await client.query<{ id: string; title: string; department_id: string }>(
          'SELECT id, title, department_id FROM documents WHERE id = $1 AND tenant_id = $2',
          [documentId, req.session!.tenantId]
        );
        if (!doc.rowCount) throw Object.assign(new Error('Document not found.'), { status: 404 });
        if (!hasDepartmentAccess(req.session!, doc.rows[0].department_id)) {
          throw Object.assign(new Error('Department boundary denied'), { status: 403 });
        }
        await client.query('DELETE FROM documents WHERE id = $1 AND tenant_id = $2', [documentId, req.session!.tenantId]);
        await audit(client, req.session!, 'document.deleted', 'document', documentId, {
          title: doc.rows[0].title,
          departmentId: doc.rows[0].department_id
        });
      });
      res.json({ success: true, message: 'Document and vectorized chunks removed from knowledge base.' });
    } catch (error) {
      next(error);
    }
  }
);
