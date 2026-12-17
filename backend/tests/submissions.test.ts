import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { SubmissionModel } from '../src/models/Submission.js';
import { AppError } from '../src/services/errors.js';
import {
  findUnverifiedEvidence,
  parseAndValidateModelJson,
  type LlmAdapter,
} from '../src/services/llmProvider.js';

const MONGODB_URI =
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/interview_scoring_test';

const validEvaluation = {
  scores: {
    communication: 4,
    technicalAbility: 5,
    problemSolving: 4,
    overallFit: 4,
  },
  feedback: {
    summary: 'Strong backend architecture reasoning with clear trade-offs.',
    perCriterion: {
      communication: {
        explanation: 'Explained concepts clearly and concisely.',
        evidence: ['Walked through validation, timeouts, and persistence order.'],
      },
      technicalAbility: {
        explanation: 'Demonstrated solid Express, Zod, and database error handling.',
        evidence: ['Mentioned AbortController timeouts and schema validation.'],
      },
      problemSolving: {
        explanation: 'Handled failure modes before returning 201.',
        evidence: ['Never return 201 until DB write succeeds.'],
      },
      overallFit: {
        explanation: 'Good alignment with backend Node.js/TypeScript expectations.',
        evidence: ['Addressed duplicate clicks and safe logging.'],
      },
    },
    strengths: ['Clear error-handling boundaries', 'Security-conscious logging'],
    improvements: ['Could elaborate on retry backoff'],
    limitations: ['Single-question synthetic sample; no live coding observed'],
  },
};

beforeAll(async () => {
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
});

beforeEach(async () => {
  await SubmissionModel.deleteMany({});
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe('parseAndValidateModelJson', () => {
  it('accepts valid integer scores 1-5 and strips optional code fences', () => {
    const raw = '```json\n' + JSON.stringify(validEvaluation) + '\n```';
    const parsed = parseAndValidateModelJson(raw);
    expect(parsed.scores.technicalAbility).toBe(5);
  });

  it('rejects malformed JSON', () => {
    expect(() => parseAndValidateModelJson('{not valid json')).toThrowError(AppError);
  });

  it('rejects out-of-range or non-integer scores', () => {
    const bad = structuredClone(validEvaluation);
    bad.scores.communication = 6;
    expect(() => parseAndValidateModelJson(JSON.stringify(bad))).toThrowError(AppError);

    bad.scores.communication = 3.5;
    expect(() => parseAndValidateModelJson(JSON.stringify(bad))).toThrowError(AppError);

    bad.scores.communication = 0;
    expect(() => parseAndValidateModelJson(JSON.stringify(bad))).toThrowError(AppError);
  });
});

describe('findUnverifiedEvidence', () => {
  it('returns empty array when all evidence quotes exist in transcript', () => {
    const transcript =
      'Walked through validation, timeouts, and persistence order. Mentioned AbortController timeouts and schema validation. Never return 201 until DB write succeeds. Addressed duplicate clicks and safe logging.';
    expect(findUnverifiedEvidence(validEvaluation, transcript)).toEqual([]);
  });

  it('flags evidence quotes not present in the original transcript', () => {
    const transcript = 'Candidate discussed basic REST APIs.';
    const unverified = findUnverifiedEvidence(validEvaluation, transcript);
    expect(unverified.length).toBeGreaterThan(0);
  });
});

describe('API endpoints', () => {
  it('GET /api/health returns service readiness without secrets', async () => {
    const app = createApp();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
    expect(res.body).not.toHaveProperty('llmApiKey');
  });

  it('POST /api/submissions rejects empty or short transcript', async () => {
    const mockAdapter: LlmAdapter = {
      evaluateTranscript: vi.fn(),
    };
    const app = createApp(mockAdapter);

    const res = await request(app)
      .post('/api/submissions')
      .send({ candidateName: 'Test', transcript: 'too short' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_INPUT');
    expect(mockAdapter.evaluateTranscript).not.toHaveBeenCalled();
  });

  it('POST /api/submissions rejects whitespace-only and oversized transcripts', async () => {
    const mockAdapter: LlmAdapter = {
      evaluateTranscript: vi.fn(),
    };
    const app = createApp(mockAdapter);

    const wsRes = await request(app)
      .post('/api/submissions')
      .send({ transcript: '   \n\t   ' });
    expect(wsRes.status).toBe(400);
    expect(wsRes.body.error.code).toBe('INVALID_INPUT');

    const hugeRes = await request(app)
      .post('/api/submissions')
      .send({ transcript: 'a'.repeat(100_005) });
    expect(hugeRes.status).toBe(400);
    expect(hugeRes.body.error.code).toBe('INVALID_INPUT');
    expect(mockAdapter.evaluateTranscript).not.toHaveBeenCalled();
  });

  it('POST /api/submissions persists valid evaluation and GET endpoints return it newest first', async () => {
    const mockAdapter: LlmAdapter = {
      evaluateTranscript: vi.fn().mockResolvedValue({
        evaluation: validEvaluation,
        model: 'mock:test-model',
      }),
    };
    const app = createApp(mockAdapter);

    const first = await request(app).post('/api/submissions').send({
      candidateName: 'Candidate One',
      transcript: 'Interviewer: Tell me about APIs. Candidate: I validate inputs with Zod.',
    });
    expect(first.status).toBe(201);
    expect(first.body.id).toBeTruthy();
    expect(first.body.scores.technicalAbility).toBe(5);

    const second = await request(app).post('/api/submissions').send({
      transcript: 'Interviewer: Explain DBs. Candidate: Use indexes and constraints.',
    });
    expect(second.status).toBe(201);

    const listRes = await request(app).get('/api/submissions');
    expect(listRes.status).toBe(200);
    expect(listRes.body.submissions).toHaveLength(2);
    expect(listRes.body.submissions[0].id).toBe(second.body.id);

    const detailRes = await request(app).get(`/api/submissions/${first.body.id}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.candidateName).toBe('Candidate One');
    expect(detailRes.body.transcript).toContain('Zod');
  });

  it('POST /api/submissions returns 502 on malformed LLM output and does not persist', async () => {
    const mockAdapter: LlmAdapter = {
      evaluateTranscript: vi
        .fn()
        .mockRejectedValue(
          new AppError(502, 'INVALID_MODEL_OUTPUT', 'Malformed JSON from model.')
        ),
    };
    const app = createApp(mockAdapter);

    const res = await request(app).post('/api/submissions').send({
      transcript: 'Valid length synthetic interview transcript for testing.',
    });

    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('INVALID_MODEL_OUTPUT');
    expect(await SubmissionModel.countDocuments()).toBe(0);
  });

  it('POST /api/submissions returns 502 on provider failure and does not persist', async () => {
    const mockAdapter: LlmAdapter = {
      evaluateTranscript: vi
        .fn()
        .mockRejectedValue(new AppError(502, 'PROVIDER_ERROR', 'Upstream timeout.')),
    };
    const app = createApp(mockAdapter);

    const res = await request(app).post('/api/submissions').send({
      transcript: 'Valid length synthetic interview transcript for testing.',
    });

    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('PROVIDER_ERROR');
    expect(await SubmissionModel.countDocuments()).toBe(0);
  });

  it('POST /api/submissions returns 503 on database failure', async () => {
    const mockAdapter: LlmAdapter = {
      evaluateTranscript: vi.fn().mockResolvedValue({
        evaluation: validEvaluation,
        model: 'mock:test-model',
      }),
    };
    const app = createApp(mockAdapter);
    const spy = vi
      .spyOn(SubmissionModel, 'create')
      .mockRejectedValueOnce(new Error('DB write error'));

    const res = await request(app).post('/api/submissions').send({
      transcript: 'Valid length synthetic interview transcript for testing.',
    });

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('DATABASE_ERROR');
    spy.mockRestore();
  });

  it('GET /api/submissions/:id returns 404 for missing or invalid ID', async () => {
    const app = createApp();
    const res1 = await request(app).get('/api/submissions/not-a-valid-id');
    expect(res1.status).toBe(404);
    expect(res1.body.error.code).toBe('NOT_FOUND');

    const res2 = await request(app).get('/api/submissions/507f1f77bcf86cd799439011');
    expect(res2.status).toBe(404);
    expect(res2.body.error.code).toBe('NOT_FOUND');
  });
});
