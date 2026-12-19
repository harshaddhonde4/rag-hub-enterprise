export function buildOpenApiSpec(serverUrl = '/api') {
  return {
    openapi: '3.0.3',
    info: {
      title: 'RAG Hub Enterprise API',
      version: '2.4.0',
      description:
        'Multi-Tenant Knowledge Intelligence Platform API with Kernel-Enforced PostgreSQL Row-Level Security (RLS), pgvector HNSW Hybrid Retrieval, RBAC, and Cryptographic Hash-Chained Audit Telemetry.'
    },
    servers: [{ url: serverUrl }],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT or rh_live_ API Key'
        }
      },
      schemas: {
        ErrorResponse: {
          type: 'object',
          properties: { error: { type: 'string' } },
          required: ['error']
        },
        RagQueryRequest: {
          type: 'object',
          required: ['question', 'departmentId'],
          properties: {
            question: { type: 'string', minLength: 3, maxLength: 4000 },
            departmentId: { type: 'string', format: 'uuid' },
            searchMode: { type: 'string', enum: ['auto', 'hybrid', 'vector', 'keyword'], default: 'auto' },
            agentMode: {
              type: 'string',
              enum: ['auto', 'finance', 'legal', 'operations', 'hr', 'security', 'general'],
              default: 'auto'
            }
          }
        },
        Citation: {
          type: 'object',
          properties: {
            documentId: { type: 'string', format: 'uuid' },
            title: { type: 'string' },
            chunk: { type: 'integer' },
            text: { type: 'string' },
            score: { type: 'number' },
            vectorScore: { type: 'number' },
            textScore: { type: 'number' },
            matchType: { type: 'string', enum: ['hybrid', 'vector', 'keyword'] }
          }
        },
        RagQueryResponse: {
          type: 'object',
          properties: {
            answer: { type: 'string' },
            citations: { type: 'array', items: { $ref: '#/components/schemas/Citation' } },
            generation: { type: 'string' },
            retrieval: { type: 'string' },
            searchMode: { type: 'string', enum: ['hybrid', 'vector', 'keyword'] },
            routing: {
              type: 'object',
              properties: {
                requestedMode: { type: 'string' },
                resolvedMode: { type: 'string' },
                autoRouted: { type: 'boolean' },
                fallbackUsed: { type: 'boolean' },
                reason: { type: 'string' },
                domainMismatchHint: { type: 'string', nullable: true }
              }
            },
            agent: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                name: { type: 'string' },
                shortLabel: { type: 'string' },
                autoRouted: { type: 'boolean' },
                confidencePct: { type: 'integer' },
                reason: { type: 'string' }
              }
            },
            verification: {
              type: 'object',
              properties: {
                scorePct: { type: 'integer' },
                status: { type: 'string', enum: ['verified', 'partial', 'unverified'] },
                supportedStatements: { type: 'integer' },
                totalStatements: { type: 'integer' }
              }
            },
            dlpNotice: { type: 'string', nullable: true }
          }
        }
      }
    },
    security: [{ BearerAuth: [] }],
    paths: {
      '/health': {
        get: {
          summary: 'API & Database Health Probe',
          security: [],
          responses: { '200': { description: 'Healthy' }, '503': { description: 'Database unavailable' } }
        }
      },
      '/openapi.json': {
        get: {
          summary: 'OpenAPI 3.0.3 Specification',
          security: [],
          responses: { '200': { description: 'OpenAPI JSON document' } }
        }
      },
      '/auth/login': {
        post: {
          summary: 'Authenticate tenant user and receive JWT',
          security: [],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['email', 'password'],
                  properties: {
                    email: { type: 'string', format: 'email' },
                    password: { type: 'string', minLength: 8 },
                    tenantSlug: { type: 'string', default: 'acme' }
                  }
                }
              }
            }
          },
          responses: { '200': { description: 'JWT issued' }, '401': { description: 'Invalid credentials' } }
        }
      },
      '/auth/platform/login': {
        post: {
          summary: 'Authenticate platform superadmin',
          security: [],
          responses: { '200': { description: 'Platform JWT issued' }, '401': { description: 'Invalid credentials' } }
        }
      },
      '/auth/change-password': {
        post: {
          summary: 'Change authenticated user password (verifies current password)',
          responses: { '200': { description: 'Password updated' }, '400': { description: 'Validation error' }, '401': { description: 'Current password incorrect' } }
        }
      },
      '/me': {
        get: {
          summary: 'Get authenticated caller profile and live department scopes',
          responses: { '200': { description: 'Live user profile' }, '401': { description: 'Unauthorized' } }
        }
      },
      '/me/export': {
        get: {
          summary: 'GDPR Art. 15/20 personal data portability export (JSON)',
          responses: { '200': { description: 'Personal profile, department memberships, and personal audit activity' } }
        }
      },
      '/departments': {
        get: {
          summary: 'List authorized departments for caller',
          responses: { '200': { description: 'Department list' } }
        }
      },
      '/departments/catalog': {
        get: {
          summary: 'List tenant departments with authorized flags',
          responses: { '200': { description: 'Department catalog' } }
        }
      },
      '/documents': {
        get: {
          summary: 'List authorized documents (optionally scoped by ?department=<uuid>)',
          parameters: [
            { name: 'department', in: 'query', schema: { type: 'string', format: 'uuid' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 200 } },
            { name: 'offset', in: 'query', schema: { type: 'integer', minimum: 0 } }
          ],
          responses: { '200': { description: 'Authorized documents' }, '403': { description: 'Department boundary denied' } }
        }
      },
      '/documents/upload': {
        post: {
          summary: 'Upload & vectorize document (tenant_admin / department_admin, scope documents:write)',
          requestBody: {
            required: true,
            content: { 'multipart/form-data': { schema: { type: 'object' } } }
          },
          responses: { '201': { description: 'Document ingested' }, '403': { description: 'Forbidden' }, '409': { description: 'Duplicate SHA-256 content' } }
        }
      },
      '/documents/{documentId}': {
        patch: {
          summary: 'Update document classification level (documents:write)',
          parameters: [{ name: 'documentId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Classification updated' }, '403': { description: 'Forbidden' }, '404': { description: 'Not found' } }
        },
        delete: {
          summary: 'Delete document and cascade vector chunks',
          parameters: [{ name: 'documentId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Deleted' }, '403': { description: 'Forbidden' }, '404': { description: 'Not found' } }
        }
      },
      '/documents/{documentId}/download': {
        get: {
          summary: 'Download DLP-sanitized assembled document text',
          parameters: [{ name: 'documentId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Sanitized plain-text attachment' }, '403': { description: 'Forbidden' }, '404': { description: 'Not found' } }
        }
      },
      '/documents/{documentId}/references': {
        get: {
          summary: 'Inspect vectorized chunks for a document',
          parameters: [{ name: 'documentId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Chunk references' } }
        }
      },
      '/documents/{documentId}/summarize-custom': {
        post: {
          summary: 'Generate structured executive, checklist, risk, or takeaway briefing',
          parameters: [{ name: 'documentId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
          responses: { '200': { description: 'Generated briefing' } }
        }
      },
      '/documents/compare': {
        post: {
          summary: 'Compare two authorized enterprise documents',
          responses: { '200': { description: 'Policy synthesis' } }
        }
      },
      '/rag/query': {
        post: {
          summary: 'Query department knowledge base via Hybrid RRF, Dense Vector, or Lexical Search',
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { $ref: '#/components/schemas/RagQueryRequest' } } }
          },
          responses: {
            '200': {
              description: 'Grounded answer and verified citations',
              content: { 'application/json': { schema: { $ref: '#/components/schemas/RagQueryResponse' } } }
            },
            '400': { description: 'Blocked by DLP prompt-injection firewall' },
            '403': { description: 'Department boundary or RBAC denied' },
            '429': { description: 'Rate limit exceeded' }
          }
        }
      },
      '/rag/evaluate': {
        post: {
          summary: 'Run automated PoC retrieval, groundedness, DLP firewall, and Kernel RLS benchmark',
          responses: { '200': { description: 'Evaluation scorecard' }, '403': { description: 'Forbidden' } }
        }
      },
      '/simulator/probe': {
        post: {
          summary: 'Execute real PostgreSQL RLS boundary penetration probe',
          responses: { '200': { description: 'Kernel RLS probe result' } }
        }
      },
      '/audit': {
        get: {
          summary: 'List immutable hash-chained audit events (tenant_admin / auditor)',
          responses: { '200': { description: 'Audit events' }, '403': { description: 'Auditor or administrator required' } }
        }
      },
      '/audit/verify': {
        post: {
          summary: 'Cryptographically validate SHA-256 hash chain and Merkle root across audit events',
          responses: { '200': { description: 'Verification report' } }
        }
      },
      '/audit/export': {
        get: {
          summary: 'Export compliance audit snapshot JSON',
          responses: { '200': { description: 'Audit export bundle' } }
        }
      },
      '/developer/keys': {
        get: { summary: 'List tenant API keys', responses: { '200': { description: 'API keys' } } },
        post: { summary: 'Create scoped API key (tenant_admin)', responses: { '201': { description: 'API key created' } } }
      },
      '/developer/webhooks': {
        get: { summary: 'List tenant webhooks', responses: { '200': { description: 'Webhooks' } } },
        post: { summary: 'Register SSRF-validated HTTPS webhook', responses: { '201': { description: 'Webhook created' } } }
      },
      '/system/health-telemetry': {
        get: { summary: 'Real-time PostgreSQL, pgvector, LLM, and process SRE telemetry', responses: { '200': { description: 'Telemetry snapshot' } } }
      },
      '/system/diagnostics/run': {
        post: { summary: 'Execute live RLS, pgvector, hash-chain, and RBAC diagnostic checks', responses: { '200': { description: 'Diagnostics report' } } }
      }
    }
  };
}
