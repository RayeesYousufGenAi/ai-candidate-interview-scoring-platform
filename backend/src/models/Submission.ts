import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const CriterionFeedbackMongooseSchema = new Schema(
  {
    explanation: { type: String, required: true },
    evidence: { type: [String], required: true, default: [] },
  },
  { _id: false }
);

const intValidator = {
  validator: (v: number) => Number.isInteger(v) && v >= 1 && v <= 5,
  message: '{VALUE} must be an integer between 1 and 5.',
};

const SubmissionSchema = new Schema(
  {
    candidateName: { type: String, required: false, maxlength: 120 },
    transcript: { type: String, required: true, maxlength: 100_000 },
    scores: {
      communication: { type: Number, required: true, min: 1, max: 5, validate: intValidator },
      technicalAbility: { type: Number, required: true, min: 1, max: 5, validate: intValidator },
      problemSolving: { type: Number, required: true, min: 1, max: 5, validate: intValidator },
      overallFit: { type: Number, required: true, min: 1, max: 5, validate: intValidator },
    },
    feedback: {
      summary: { type: String, required: true },
      perCriterion: {
        communication: { type: CriterionFeedbackMongooseSchema, required: true },
        technicalAbility: { type: CriterionFeedbackMongooseSchema, required: true },
        problemSolving: { type: CriterionFeedbackMongooseSchema, required: true },
        overallFit: { type: CriterionFeedbackMongooseSchema, required: true },
      },
      strengths: { type: [String], required: true, default: [] },
      improvements: { type: [String], required: true, default: [] },
      limitations: { type: [String], required: true, default: [] },
    },
    model: { type: String, required: true },
    rubricVersion: { type: String, required: true },
    createdAt: { type: Date, required: true, default: () => new Date(), index: true },
  },
  {
    versionKey: false,
  }
);

SubmissionSchema.index({ createdAt: -1 });

export type SubmissionDocument = InferSchemaType<typeof SubmissionSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const SubmissionModel =
  mongoose.models.Submission || mongoose.model('Submission', SubmissionSchema);
