import { Router } from 'express';
import { z } from 'zod';
import { authenticate, hasDepartmentAccess, requireCapability } from '../auth.js';
import { audit, inTenantTransaction } from '../db.js';
import { embed, generateGroundedAnswer, getLlmRuntimeInfo, localEmbedding } from '../ingestion.js';
import { incrementCounter } from '../metrics.js';
import { rateLimit } from '../security.js';
import { dispatchTenantWebhooks } from '../services/documents.js';

const vector = (values: number[]) => `[${values.join(',')}]`;

export const ragRouter = Router();

ragRouter.post(
  '/rag/query',
  rateLimit('rag-query', 60, 60_000),
  authenticate,
  requireCapability('rag:query', 'rag:query'),
  async (req, res, next) => {
    try {
      const body = z
        .object({
          question: z.string().min(3).max(4_000),
          departmentId: z.string().uuid(),
          searchMode: z.enum(['hybrid', 'vector', 'keyword']).default('hybrid')
        })
        .parse(req.body);

      if (!hasDepartmentAccess(req.session!, body.departmentId)) {
        return res.status(403).json({ error: 'Department boundary denied' });
      }

      const providerEmbedding = await embed([body.question]);
      const questionEmbedding = providerEmbedding?.[0] ?? localEmbedding(body.question);

      const citations = await inTenantTransaction(req.session!, async client => {
        let rows: Array<{
          text: string;
          chunk: number;
          documentId: string;
          title: string;
          score: number;
          vectorScore: number;
          textScore: number;
          matchType: string;
        }>;

        if (body.searchMode === 'vector') {
          const sql = `
            SELECT c.content AS text, c.chunk_index AS chunk, d.id AS "documentId", d.title,
                   ROUND(GREATEST(0, LEAST(1, 1 - (c.embedding <=> $3::vector)))::numeric, 4)::float AS score,
                   ROUND(GREATEST(0, LEAST(1, 1 - (c.embedding <=> $3::vector)))::numeric, 4)::float AS "vectorScore",
                   0.0::float AS "textScore",
                   'vector' AS "matchType"
            FROM document_chunks c
            JOIN documents d ON d.id = c.document_id
            WHERE c.tenant_id = $1 AND c.department_id = $2 AND d.status = 'ready' AND c.embedding IS NOT NULL
            ORDER BY c.embedding <=> $3::vector
            LIMIT 5
          `;
          rows = (await client.query(sql, [req.session!.tenantId, body.departmentId, vector(questionEmbedding)])).rows;
        } else if (body.searchMode === 'keyword') {
          const sql = `
            SELECT c.content AS text, c.chunk_index AS chunk, d.id AS "documentId", d.title,
                   ROUND(ts_rank_cd(to_tsvector('english', regexp_replace(c.content || ' ' || d.title, '[-_.]', ' ', 'g')), websearch_to_tsquery('english', $3))::numeric, 4)::float AS score,
                   0.0::float AS "vectorScore",
                   ROUND(ts_rank_cd(to_tsvector('english', regexp_replace(c.content || ' ' || d.title, '[-_.]', ' ', 'g')), websearch_to_tsquery('english', $3))::numeric, 4)::float AS "textScore",
                   'keyword' AS "matchType"
            FROM document_chunks c
            JOIN documents d ON d.id = c.document_id
            WHERE c.tenant_id = $1 AND c.department_id = $2 AND d.status = 'ready'
              AND to_tsvector('english', regexp_replace(c.content || ' ' || d.title, '[-_.]', ' ', 'g')) @@ websearch_to_tsquery('english', $3)
            ORDER BY score DESC
            LIMIT 5
          `;
          rows = (await client.query(sql, [req.session!.tenantId, body.departmentId, body.question])).rows;
        } else {
          const sql = `
            WITH vector_search AS (
              SELECT c.id, c.content AS text, c.chunk_index AS chunk, d.id AS "documentId", d.title,
                     GREATEST(0, LEAST(1, 1 - (c.embedding <=> $3::vector))) AS vec_score,
                     ROW_NUMBER() OVER (ORDER BY c.embedding <=> $3::vector) AS vec_rank
              FROM document_chunks c
              JOIN documents d ON d.id = c.document_id
              WHERE c.tenant_id = $1 AND c.department_id = $2 AND d.status = 'ready' AND c.embedding IS NOT NULL
              LIMIT 25
            ),
            text_search AS (
              SELECT c.id, c.content AS text, c.chunk_index AS chunk, d.id AS "documentId", d.title,
                     ts_rank_cd(to_tsvector('english', regexp_replace(c.content || ' ' || d.title, '[-_.]', ' ', 'g')), websearch_to_tsquery('english', $4)) AS text_score,
                     ROW_NUMBER() OVER (ORDER BY ts_rank_cd(to_tsvector('english', regexp_replace(c.content || ' ' || d.title, '[-_.]', ' ', 'g')), websearch_to_tsquery('english', $4)) DESC) AS text_rank
              FROM document_chunks c
              JOIN documents d ON d.id = c.document_id
              WHERE c.tenant_id = $1 AND c.department_id = $2 AND d.status = 'ready'
                AND to_tsvector('english', regexp_replace(c.content || ' ' || d.title, '[-_.]', ' ', 'g')) @@ websearch_to_tsquery('english', $4)
              LIMIT 25
            )
            SELECT
              COALESCE(v.id, t.id) AS id,
              COALESCE(v.text, t.text) AS text,
              COALESCE(v.chunk, t.chunk) AS chunk,
              COALESCE(v."documentId", t."documentId") AS "documentId",
              COALESCE(v.title, t.title) AS title,
              ROUND(COALESCE(v.vec_score, 0)::numeric, 4)::float AS "vectorScore",
              ROUND(COALESCE(t.text_score, 0)::numeric, 4)::float AS "textScore",
              ROUND((COALESCE(1.0 / (60 + v.vec_rank), 0.0) + COALESCE(1.0 / (60 + t.text_rank), 0.0))::numeric, 6)::float AS score,
              CASE
                WHEN v.id IS NOT NULL AND t.id IS NOT NULL THEN 'hybrid'
                WHEN v.id IS NOT NULL THEN 'vector'
                ELSE 'keyword'
              END AS "matchType"
            FROM vector_search v
            FULL OUTER JOIN text_search t ON v.id = t.id
            ORDER BY score DESC
            LIMIT 5
          `;
          rows = (
            await client.query(sql, [req.session!.tenantId, body.departmentId, vector(questionEmbedding), body.question])
          ).rows;
        }

        await audit(client, req.session!, 'rag.query', 'department', body.departmentId, {
          searchMode: body.searchMode,
          retrieval: providerEmbedding ? 'provider-pgvector' : 'local-pgvector',
          results: rows.length
        });
        return rows;
      });

      incrementCounter('ragQueries');
      const generated = await generateGroundedAnswer(body.question, citations);
      const llm = getLlmRuntimeInfo();
      const retrievalDescription =
        body.searchMode === 'hybrid'
          ? providerEmbedding
            ? 'Hybrid RRF (OpenAI pgvector dense + PostgreSQL lexical text-search)'
            : 'Hybrid RRF (pgvector cosine + PostgreSQL tsvector lexical)'
          : body.searchMode === 'vector'
          ? providerEmbedding
            ? 'Dense pgvector cosine similarity (OpenAI)'
            : 'Dense pgvector cosine similarity'
          : 'PostgreSQL full-text lexical ranking (tsvector / websearch_to_tsquery)';

      void dispatchTenantWebhooks(req.session!.tenantId, 'copilot.query', {
        departmentId: body.departmentId,
        searchMode: body.searchMode,
        citationsCount: citations.length
      });

      res.json({
        answer:
          generated ??
          (citations.length
            ? `Authorized evidence (LLM unavailable):\n\n${citations.map(c => c.text).join('\n\n')}`
            : 'No authorized material was found in this department.'),
        citations,
        generation: generated
          ? `${llm.provider} (${llm.model}) grounded generation`
          : citations.length
          ? 'Authorized retrieval fallback'
          : 'No matching department knowledge',
        retrieval: retrievalDescription,
        searchMode: body.searchMode
      });
    } catch (error) {
      next(error);
    }
  }
);

ragRouter.post('/rag/feedback', authenticate, requireCapability('rag:query'), async (req, res, next) => {
  try {
    const body = z
      .object({
        question: z.string().min(1).max(4_000),
        rating: z.enum(['positive', 'negative']),
        departmentId: z.string().uuid(),
        comment: z.string().max(1000).optional()
      })
      .parse(req.body);

    if (!hasDepartmentAccess(req.session!, body.departmentId)) {
      return res.status(403).json({ error: 'Department boundary denied' });
    }

    await inTenantTransaction(req.session!, client =>
      audit(client, req.session!, 'rag.feedback', 'department', body.departmentId, {
        rating: body.rating,
        question: body.question.slice(0, 200),
        comment: body.comment || null
      })
    );
    res.json({ success: true, message: 'Thank you for your feedback!' });
  } catch (error) {
    next(error);
  }
});
