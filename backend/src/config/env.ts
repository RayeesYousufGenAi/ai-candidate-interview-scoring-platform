import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load from project root .env first, then backend/.env if present
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export type LlmProviderName = 'openai' | 'anthropic' | 'gemini' | 'ollama';

export interface AppConfig {
  port: number;
  nodeEnv: string;
  frontendOrigin: string;
  mongodbUri: string;
  llmProvider: LlmProviderName;
  llmModel: string;
  llmApiKey: string;
  llmBaseUrl: string;
  llmTimeoutMs: number;
}

function parseProvider(raw: string | undefined): LlmProviderName {
  const val = (raw ?? 'openai').trim().toLowerCase();
  if (val === 'openai' || val === 'anthropic' || val === 'gemini' || val === 'ollama') {
    return val;
  }
  return 'openai';
}

export function getConfig(): AppConfig {
  const port = Number(process.env.PORT || 4000);
  const llmTimeoutMs = Number(process.env.LLM_TIMEOUT_MS || 30000);

  return {
    port: Number.isFinite(port) ? port : 4000,
    nodeEnv: process.env.NODE_ENV || 'development',
    frontendOrigin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
    mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/interview_scoring',
    llmProvider: parseProvider(process.env.LLM_PROVIDER),
    llmModel: process.env.LLM_MODEL || 'gpt-4o-mini',
    llmApiKey:
      process.env.LLM_API_KEY ||
      process.env.OPENAI_API_KEY ||
      process.env.ANTHROPIC_API_KEY ||
      process.env.GEMINI_API_KEY ||
      '',
    llmBaseUrl: process.env.LLM_BASE_URL || '',
    llmTimeoutMs: Number.isFinite(llmTimeoutMs) && llmTimeoutMs > 0 ? llmTimeoutMs : 30000,
  };
}
