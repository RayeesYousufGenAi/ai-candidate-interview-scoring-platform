import { z } from 'zod';

export const RUBRIC_VERSION = 'v1.0';
export const MAX_TRANSCRIPT_LENGTH = 100_000;
export const MIN_TRANSCRIPT_LENGTH = 10;

export const CreateSubmissionInputSchema = z.object({
  candidateName: z
    .string()
    .trim()
    .max(120, 'Candidate name must be 120 characters or fewer.')
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
  transcript: z
    .string({ required_error: 'Transcript is required.' })
    .trim()
    .min(
      MIN_TRANSCRIPT_LENGTH,
      `Transcript must be at least ${MIN_TRANSCRIPT_LENGTH} characters.`
    )
    .max(
      MAX_TRANSCRIPT_LENGTH,
      `Transcript must be ${MAX_TRANSCRIPT_LENGTH} characters or fewer.`
    ),
});

export const ScoreIntSchema = z
  .number()
  .int('Score must be an integer.')
  .min(1, 'Score must be at least 1.')
  .max(5, 'Score must be at most 5.');

export const CriterionFeedbackSchema = z.object({
  explanation: z.string().trim().min(1, 'Criterion explanation is required.'),
  evidence: z.array(z.string()),
});

export const LlmEvaluationSchema = z.object({
  scores: z.object({
    communication: ScoreIntSchema,
    technicalAbility: ScoreIntSchema,
    problemSolving: ScoreIntSchema,
    overallFit: ScoreIntSchema,
  }),
  feedback: z.object({
    summary: z.string().trim().min(1, 'Summary is required.'),
    perCriterion: z.object({
      communication: CriterionFeedbackSchema,
      technicalAbility: CriterionFeedbackSchema,
      problemSolving: CriterionFeedbackSchema,
      overallFit: CriterionFeedbackSchema,
    }),
    strengths: z.array(z.string()),
    improvements: z.array(z.string()),
    limitations: z.array(z.string()),
  }),
});

export type CreateSubmissionInput = z.infer<typeof CreateSubmissionInputSchema>;
export type LlmEvaluation = z.infer<typeof LlmEvaluationSchema>;
