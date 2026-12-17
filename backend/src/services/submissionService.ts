import mongoose from 'mongoose';
import { SubmissionModel } from '../models/Submission.js';
import {
  CreateSubmissionInputSchema,
  RUBRIC_VERSION,
  type LlmEvaluation,
} from '../schemas/submission.js';
import { AppError } from './errors.js';
import { findUnverifiedEvidence, type LlmAdapter } from './llmProvider.js';

export interface SubmissionSummary {
  id: string;
  candidateName?: string;
  scores: LlmEvaluation['scores'];
  model: string;
  rubricVersion: string;
  createdAt: string;
}

export interface SubmissionDetail extends SubmissionSummary {
  transcript: string;
  feedback: LlmEvaluation['feedback'];
}

interface SubmissionRecord {
  _id: mongoose.Types.ObjectId;
  candidateName?: string;
  transcript: string;
  scores: LlmEvaluation['scores'];
  feedback: LlmEvaluation['feedback'];
  model: string;
  rubricVersion: string;
  createdAt: Date;
}

function toSummary(doc: Omit<SubmissionRecord, 'transcript' | 'feedback'>): SubmissionSummary {
  return {
    id: doc._id.toString(),
    candidateName: doc.candidateName,
    scores: doc.scores,
    model: doc.model,
    rubricVersion: doc.rubricVersion,
    createdAt: doc.createdAt.toISOString(),
  };
}

function toDetail(doc: SubmissionRecord): SubmissionDetail {
  return {
    ...toSummary(doc),
    transcript: doc.transcript,
    feedback: doc.feedback,
  };
}

export class SubmissionService {
  private readonly llmAdapter: LlmAdapter;

  constructor(llmAdapter: LlmAdapter) {
    this.llmAdapter = llmAdapter;
  }

  async createSubmission(rawInput: unknown): Promise<SubmissionDetail> {
    const parsed = CreateSubmissionInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new AppError(
        400,
        'INVALID_INPUT',
        parsed.error.issues[0]?.message || 'Invalid submission input.',
        parsed.error.flatten()
      );
    }

    const { candidateName, transcript } = parsed.data;
    const { evaluation, model } = await this.llmAdapter.evaluateTranscript(transcript);

    const unverifiedQuotes = findUnverifiedEvidence(evaluation, transcript);
    const limitations =
      unverifiedQuotes.length > 0
        ? [
            ...evaluation.feedback.limitations,
            `Evidence verification notice: ${unverifiedQuotes.length} quoted item(s) did not match the transcript verbatim and require human verification.`,
          ]
        : evaluation.feedback.limitations;

    try {
      const created = await SubmissionModel.create({
        candidateName,
        transcript,
        scores: evaluation.scores,
        feedback: {
          ...evaluation.feedback,
          limitations,
        },
        model,
        rubricVersion: RUBRIC_VERSION,
        createdAt: new Date(),
      });

      return toDetail(created.toObject());
    } catch {
      throw new AppError(
        503,
        'DATABASE_ERROR',
        'Failed to persist evaluation result to the database.'
      );
    }
  }

  async listSubmissions(): Promise<SubmissionSummary[]> {
    try {
      const docs = await SubmissionModel.find(
        {},
        { candidateName: 1, scores: 1, model: 1, rubricVersion: 1, createdAt: 1 }
      )
        .sort({ createdAt: -1 })
        .lean<Array<Omit<SubmissionRecord, 'transcript' | 'feedback'>>>();

      return docs.map(toSummary);
    } catch {
      throw new AppError(503, 'DATABASE_ERROR', 'Failed to retrieve submissions from database.');
    }
  }

  async getSubmissionById(id: string): Promise<SubmissionDetail> {
    if (!mongoose.isValidObjectId(id)) {
      throw new AppError(404, 'NOT_FOUND', 'Submission not found.');
    }

    let doc: SubmissionRecord | null;
    try {
      doc = await SubmissionModel.findById(id).lean<SubmissionRecord | null>();
    } catch {
      throw new AppError(503, 'DATABASE_ERROR', 'Failed to retrieve submission from database.');
    }

    if (!doc) {
      throw new AppError(404, 'NOT_FOUND', 'Submission not found.');
    }

    return toDetail(doc);
  }
}
