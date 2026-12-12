import { PRESETS } from '@/lib/presets';

const errorSchema = {
  type: 'object',
  required: ['error'],
  properties: {
    error: {
      type: 'object',
      required: ['code', 'message', 'hint', 'docs'],
      properties: {
        code: { type: 'string' },
        message: { type: 'string' },
        hint: { type: 'string' },
        docs: { type: 'string' },
      },
    },
  },
};

const auth = [{ bearer: [] }, { apiKey: [] }];
const err = (description: string) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
});

export function GET() {
  const spec = {
    openapi: '3.1.0',
    info: { title: 'Mastering API', version: '0.1.0', description: 'Audio mastering for developers. Keys are server-side only; browser requests are rejected with 403.' },
    servers: [{ url: '/' }],
    components: {
      securitySchemes: {
        bearer: { type: 'http', scheme: 'bearer', description: 'bwb_live_... key' },
        apiKey: { type: 'apiKey', in: 'header', name: 'x-api-key' },
      },
      schemas: {
        Error: errorSchema,
        Master: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            status: { type: 'string', enum: ['processing', 'done', 'failed'] },
            presetId: { type: 'string' },
            mode: { type: 'string', enum: ['song', 'podcast', 'film'] },
            targetLufs: { type: 'number', minimum: -24, maximum: -2 },
            audioSeconds: { type: 'number', nullable: true },
            billedMinutes: { type: 'number', nullable: true },
            download: { type: 'object', nullable: true, properties: { url: { type: 'string' }, expiresAt: { type: 'string', format: 'date-time' } } },
          },
        },
      },
    },
    paths: {
      '/api/v1/presets': { get: { summary: 'List presets (public)', responses: { 200: { description: 'OK' } } } },
      '/api/v1/quote': {
        get: {
          summary: 'Quote billed minutes (public)',
          parameters: [{ name: 'seconds', in: 'query', required: true, schema: { type: 'number' } }],
          responses: { 200: { description: 'OK' }, 422: err('Invalid seconds') },
        },
      },
      '/api/v1/account': { get: { summary: 'Account balance', security: auth, responses: { 200: { description: 'OK' }, 401: err('Unauthorized'), 403: err('Browser origin') } } },
      '/api/v1/uploads': {
        post: { summary: 'Mint a signed upload URL (up to 50 MB)', security: auth, responses: { 201: { description: 'uploadId and signedUrl' }, 413: err('Too large'), 503: err('Storage not configured') } },
      },
      '/api/v1/masters': {
        post: {
          summary: 'Create a mastering job',
          security: auth,
          parameters: [{ name: 'Idempotency-Key', in: 'header', schema: { type: 'string' } }],
          requestBody: {
            content: {
              'multipart/form-data': {
                schema: {
                  type: 'object',
                  properties: {
                    file: { type: 'string', format: 'binary', description: 'WAV, up to 4 MB' },
                    preset: { type: 'string', enum: PRESETS.map((p) => p.id) },
                    mode: { type: 'string', enum: ['song', 'podcast', 'film'] },
                    targetLufs: { type: 'number', minimum: -24, maximum: -2 },
                    inputGainDb: { type: 'number', minimum: -24, maximum: 24 },
                    macroTrims: { type: 'string', description: 'JSON object, values -50..50' },
                    macrosAbsolute: { type: 'string', description: 'JSON object, values 0..100 (0 = off)' },
                    webhookUrl: { type: 'string', format: 'uri' },
                  },
                },
              },
              'application/json': {
                schema: { type: 'object', required: ['uploadId'], properties: { uploadId: { type: 'string' } } },
              },
            },
          },
          responses: {
            202: { description: 'Accepted', content: { 'application/json': { schema: { $ref: '#/components/schemas/Master' } } } },
            402: err('Insufficient balance or spend cap'),
            409: err('Idempotency key in progress'),
            413: err('File over 4 MB on multipart'),
            422: err('Validation failed, probe blocked, or idempotency mismatch'),
            429: err('Rate limited (12/min), see Retry-After'),
          },
        },
        get: { summary: 'List masters', security: auth, responses: { 200: { description: 'OK' } } },
      },
      '/api/v1/masters/{id}': {
        get: {
          summary: 'Poll a master; returns a download link while the master is kept (5 minutes)',
          security: auth,
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'OK', content: { 'application/json': { schema: { $ref: '#/components/schemas/Master' } } } }, 404: err('Not found') },
        },
      },
      '/api/v1/masters/{id}/audio': {
        get: { summary: 'Download the mastered WAV', security: auth, responses: { 200: { description: 'audio/wav' }, 409: err('Not ready') } },
      },
      '/api/v1/openapi.json': { get: { summary: 'This document', responses: { 200: { description: 'OK' } } } },
    },
  };
  return Response.json(spec);
}
