export interface EvaluationScores {
  communication: number;
  technicalAbility: number;
  problemSolving: number;
  overallFit: number;
}

export interface CriterionFeedback {
  explanation: string;
  evidence: string[];
}

export interface EvaluationFeedback {
  summary: string;
  perCriterion: {
    communication: CriterionFeedback;
    technicalAbility: CriterionFeedback;
    problemSolving: CriterionFeedback;
    overallFit: CriterionFeedback;
  };
  strengths: string[];
  improvements: string[];
  limitations: string[];
}

export interface SubmissionSummary {
  id: string;
  candidateName?: string;
  scores: EvaluationScores;
  model: string;
  rubricVersion: string;
  createdAt: string;
}

export interface SubmissionDetail extends SubmissionSummary {
  transcript: string;
  feedback: EvaluationFeedback;
}

export interface HealthStatus {
  status: string;
  database: string;
  llmProvider: string;
  llmModel: string;
  llmConfigured: boolean;
}
