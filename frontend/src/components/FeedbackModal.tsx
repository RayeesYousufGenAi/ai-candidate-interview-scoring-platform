import { useEffect } from 'react';
import type { SubmissionDetail } from '../types/submission';

interface FeedbackModalProps {
  submission: SubmissionDetail | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
}

const CRITERION_LABELS: Array<{
  key: keyof SubmissionDetail['feedback']['perCriterion'];
  label: string;
}> = [
  { key: 'communication', label: 'Communication' },
  { key: 'technicalAbility', label: 'Technical Ability' },
  { key: 'problemSolving', label: 'Problem-Solving' },
  { key: 'overallFit', label: 'Overall Fit' },
];

export function FeedbackModal({ submission, loading, error, onClose }: FeedbackModalProps) {
  useEffect(() => {
    if (!submission && !loading && !error) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [submission, loading, error, onClose]);

  if (!submission && !loading && !error) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={onClose}
    >
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 id="modal-title">
              {submission?.candidateName || 'Anonymous Candidate'} — Advisory Feedback
            </h2>
            {submission && (
              <p className="muted">
                Evaluated {new Date(submission.createdAt).toLocaleString()} · Model:{' '}
                <code>{submission.model}</code> · Rubric: <code>{submission.rubricVersion}</code>
              </p>
            )}
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            aria-label="Close feedback modal"
          >
            Close
          </button>
        </div>

        {loading && <p>Loading feedback details...</p>}
        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        {submission && (
          <div className="modal-body">
            <div className="advisory-banner">
              AI-generated advisory feedback (1–5 scale). Provisional only — human review is
              required before making any hiring decision.
            </div>

            <div className="score-grid">
              <div className="score-box">
                <span>Communication</span>
                <strong>{submission.scores.communication} / 5</strong>
                <div className="score-bar" aria-hidden="true">
                  <div
                    className="score-bar-fill"
                    style={{ width: `${(submission.scores.communication / 5) * 100}%` }}
                  />
                </div>
              </div>
              <div className="score-box">
                <span>Technical Ability</span>
                <strong>{submission.scores.technicalAbility} / 5</strong>
                <div className="score-bar" aria-hidden="true">
                  <div
                    className="score-bar-fill"
                    style={{ width: `${(submission.scores.technicalAbility / 5) * 100}%` }}
                  />
                </div>
              </div>
              <div className="score-box">
                <span>Problem-Solving</span>
                <strong>{submission.scores.problemSolving} / 5</strong>
                <div className="score-bar" aria-hidden="true">
                  <div
                    className="score-bar-fill"
                    style={{ width: `${(submission.scores.problemSolving / 5) * 100}%` }}
                  />
                </div>
              </div>
              <div className="score-box score-box-highlight">
                <span>Overall Fit</span>
                <strong>{submission.scores.overallFit} / 5</strong>
                <div className="score-bar" aria-hidden="true">
                  <div
                    className="score-bar-fill"
                    style={{ width: `${(submission.scores.overallFit / 5) * 100}%` }}
                  />
                </div>
              </div>
            </div>

            <h3>Summary</h3>
            <p>{submission.feedback.summary}</p>

            <h3>Criterion Breakdown</h3>
            <div className="criteria-list">
              {CRITERION_LABELS.map(({ key, label }) => {
                const item = submission.feedback.perCriterion[key];
                return (
                  <div key={key} className="criterion-card">
                    <h4>
                      {label} ({submission.scores[key]}/5)
                    </h4>
                    <p>{item.explanation}</p>
                    {item.evidence.length > 0 && (
                      <ul>
                        {item.evidence.map((ev, idx) => (
                          <li key={idx}>
                            <em>“{ev}”</em>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="three-col">
              <div>
                <h3>Strengths</h3>
                {submission.feedback.strengths.length > 0 ? (
                  <ul>
                    {submission.feedback.strengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">None noted.</p>
                )}
              </div>
              <div>
                <h3>Improvements</h3>
                {submission.feedback.improvements.length > 0 ? (
                  <ul>
                    {submission.feedback.improvements.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">None noted.</p>
                )}
              </div>
              <div>
                <h3>Limitations</h3>
                {submission.feedback.limitations.length > 0 ? (
                  <ul>
                    {submission.feedback.limitations.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">None noted.</p>
                )}
              </div>
            </div>

            <h3>Original Transcript</h3>
            <pre className="transcript-box">{submission.transcript}</pre>
          </div>
        )}
      </div>
    </div>
  );
}
