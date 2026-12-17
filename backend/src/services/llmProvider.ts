import { getConfig, type AppConfig } from '../config/env.js';
import { LlmEvaluationSchema, type LlmEvaluation } from '../schemas/submission.js';
import { AppError } from './errors.js';
import {
  INTERVIEW_EVALUATION_SYSTEM_PROMPT,
  buildTranscriptUserMessage,
} from './prompt.js';

export interface LlmAdapterResult {
  evaluation: LlmEvaluation;
  model: string;
}

export interface LlmAdapter {
  evaluateTranscript(transcript: string): Promise<LlmAdapterResult>;
}

const OPENAI_JSON_SCHEMA = {
  name: 'interview_evaluation',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['scores', 'feedback'],
    properties: {
      scores: {
        type: 'object',
        additionalProperties: false,
        required: ['communication', 'technicalAbility', 'problemSolving', 'overallFit'],
        properties: {
          communication: { type: 'integer', minimum: 1, maximum: 5 },
          technicalAbility: { type: 'integer', minimum: 1, maximum: 5 },
          problemSolving: { type: 'integer', minimum: 1, maximum: 5 },
          overallFit: { type: 'integer', minimum: 1, maximum: 5 },
        },
      },
      feedback: {
        type: 'object',
        additionalProperties: false,
        required: ['summary', 'perCriterion', 'strengths', 'improvements', 'limitations'],
        properties: {
          summary: { type: 'string' },
          perCriterion: {
            type: 'object',
            additionalProperties: false,
            required: ['communication', 'technicalAbility', 'problemSolving', 'overallFit'],
            properties: {
              communication: {
                type: 'object',
                additionalProperties: false,
                required: ['explanation', 'evidence'],
                properties: {
                  explanation: { type: 'string' },
                  evidence: { type: 'array', items: { type: 'string' } },
                },
              },
              technicalAbility: {
                type: 'object',
                additionalProperties: false,
                required: ['explanation', 'evidence'],
                properties: {
                  explanation: { type: 'string' },
                  evidence: { type: 'array', items: { type: 'string' } },
                },
              },
              problemSolving: {
                type: 'object',
                additionalProperties: false,
                required: ['explanation', 'evidence'],
                properties: {
                  explanation: { type: 'string' },
                  evidence: { type: 'array', items: { type: 'string' } },
                },
              },
              overallFit: {
                type: 'object',
                additionalProperties: false,
                required: ['explanation', 'evidence'],
                properties: {
                  explanation: { type: 'string' },
                  evidence: { type: 'array', items: { type: 'string' } },
                },
              },
            },
          },
          strengths: { type: 'array', items: { type: 'string' } },
          improvements: { type: 'array', items: { type: 'string' } },
          limitations: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
};

export function parseAndValidateModelJson(rawText: string): LlmEvaluation {
  const trimmed = rawText.trim();
  // Strip optional markdown code fences if a provider includes them
  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(withoutFences);
  } catch {
    throw new AppError(
      502,
      'INVALID_MODEL_OUTPUT',
      'Model returned malformed JSON that could not be parsed.'
    );
  }

  const validated = LlmEvaluationSchema.safeParse(parsed);
  if (!validated.success) {
    throw new AppError(
      502,
      'INVALID_MODEL_OUTPUT',
      'Model JSON did not match the required evaluation schema.',
      validated.error.flatten()
    );
  }

  return validated.data;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AppError(504, 'PROVIDER_ERROR', 'LLM provider request timed out.');
    }
    throw new AppError(502, 'PROVIDER_ERROR', 'Failed to reach LLM provider.');
  } finally {
    clearTimeout(timer);
  }
}

export class ConfigurableLlmAdapter implements LlmAdapter {
  private readonly config: AppConfig;

  constructor(config: AppConfig = getConfig()) {
    this.config = config;
  }

  async evaluateTranscript(transcript: string): Promise<LlmAdapterResult> {
    const { llmProvider, llmModel, llmApiKey, llmBaseUrl, llmTimeoutMs } = this.config;

    if (llmProvider !== 'ollama' && (!llmApiKey || llmApiKey === 'your-api-key-here')) {
      throw new AppError(
        502,
        'PROVIDER_ERROR',
        `LLM API key is not configured for provider "${llmProvider}". Set LLM_API_KEY in .env.`
      );
    }

    const userMessage = buildTranscriptUserMessage(transcript);
    let rawText = '';

    if (llmProvider === 'openai') {
      const base = (llmBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
      const res = await fetchWithTimeout(
        `${base}/chat/completions`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${llmApiKey}`,
          },
          body: JSON.stringify({
            model: llmModel,
            temperature: 0.1,
            response_format: {
              type: 'json_schema',
              json_schema: OPENAI_JSON_SCHEMA,
            },
            messages: [
              { role: 'system', content: INTERVIEW_EVALUATION_SYSTEM_PROMPT },
              { role: 'user', content: userMessage },
            ],
          }),
        },
        llmTimeoutMs
      );

      if (!res.ok) {
        throw new AppError(502, 'PROVIDER_ERROR', `OpenAI provider error (HTTP ${res.status}).`);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawText = data.choices?.[0]?.message?.content ?? '';
    } else if (llmProvider === 'anthropic') {
      const base = (llmBaseUrl || 'https://api.anthropic.com/v1').replace(/\/+$/, '');
      const res = await fetchWithTimeout(
        `${base}/messages`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': llmApiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: llmModel,
            max_tokens: 2048,
            temperature: 0.1,
            system: INTERVIEW_EVALUATION_SYSTEM_PROMPT,
            messages: [{ role: 'user', content: userMessage }],
          }),
        },
        llmTimeoutMs
      );

      if (!res.ok) {
        throw new AppError(
          502,
          'PROVIDER_ERROR',
          `Anthropic provider error (HTTP ${res.status}).`
        );
      }
      const data = (await res.json()) as {
        content?: Array<{ type?: string; text?: string }>;
      };
      rawText = data.content?.find((c) => c.type === 'text')?.text ?? '';
    } else if (llmProvider === 'gemini') {
      const base = (llmBaseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(
        /\/+$/,
        ''
      );
      const res = await fetchWithTimeout(
        `${base}/models/${encodeURIComponent(llmModel)}:generateContent?key=${encodeURIComponent(
          llmApiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: INTERVIEW_EVALUATION_SYSTEM_PROMPT }] },
            contents: [{ role: 'user', parts: [{ text: userMessage }] }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json',
            },
          }),
        },
        llmTimeoutMs
      );

      if (!res.ok) {
        throw new AppError(502, 'PROVIDER_ERROR', `Gemini provider error (HTTP ${res.status}).`);
      }
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    } else {
      // Ollama local API
      const base = (llmBaseUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '');
      const res = await fetchWithTimeout(
        `${base}/api/chat`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: llmModel,
            stream: false,
            format: 'json',
            options: { temperature: 0.1 },
            messages: [
              { role: 'system', content: INTERVIEW_EVALUATION_SYSTEM_PROMPT },
              { role: 'user', content: userMessage },
            ],
          }),
        },
        llmTimeoutMs
      );

      if (!res.ok) {
        throw new AppError(502, 'PROVIDER_ERROR', `Ollama provider error (HTTP ${res.status}).`);
      }
      const data = (await res.json()) as { message?: { content?: string } };
      rawText = data.message?.content ?? '';
    }

    if (!rawText) {
      throw new AppError(502, 'INVALID_MODEL_OUTPUT', 'LLM provider returned an empty response.');
    }

    const evaluation = parseAndValidateModelJson(rawText);
    return { evaluation, model: `${llmProvider}:${llmModel}` };
  }
}

function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[“”"'`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findUnverifiedEvidence(
  evaluation: LlmEvaluation,
  transcript: string
): string[] {
  const normalizedTranscript = normalizeForMatch(transcript);
  const unverified: string[] = [];

  const criteria = Object.values(evaluation.feedback.perCriterion);
  for (const criterion of criteria) {
    for (const quote of criterion.evidence) {
      const normalizedQuote = normalizeForMatch(quote);
      if (normalizedQuote.length > 0 && !normalizedTranscript.includes(normalizedQuote)) {
        unverified.push(quote);
      }
    }
  }

  return unverified;
}
