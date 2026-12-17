import type {
  HealthStatus,
  SubmissionDetail,
  SubmissionSummary,
} from '../types/submission';

const API_BASE = '/api';

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(message: string, code = 'API_ERROR', status = 500) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
  }
}

async function handleResponse<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as {
    error?: { code?: string; message?: string };
  };

  if (!res.ok) {
    throw new ApiClientError(
      data.error?.message || `Request failed (HTTP ${res.status}).`,
      data.error?.code || 'API_ERROR',
      res.status
    );
  }

  return data as T;
}

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await fetch(`${API_BASE}/health`);
  return handleResponse<HealthStatus>(res);
}

export async function submitTranscript(payload: {
  candidateName?: string;
  transcript: string;
}): Promise<SubmissionDetail> {
  const res = await fetch(`${API_BASE}/submissions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleResponse<SubmissionDetail>(res);
}

export async function fetchSubmissions(): Promise<SubmissionSummary[]> {
  const res = await fetch(`${API_BASE}/submissions`);
  const data = await handleResponse<{ submissions: SubmissionSummary[] }>(res);
  return data.submissions;
}

export async function fetchSubmissionById(id: string): Promise<SubmissionDetail> {
  const res = await fetch(`${API_BASE}/submissions/${encodeURIComponent(id)}`);
  return handleResponse<SubmissionDetail>(res);
}
