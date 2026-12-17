import { useCallback, useEffect, useState } from 'react';
import {
  ApiClientError,
  fetchHealth,
  fetchSubmissionById,
  fetchSubmissions,
} from './api/client';
import { FeedbackModal } from './components/FeedbackModal';
import { SubmissionsTable } from './components/SubmissionsTable';
import { TranscriptForm } from './components/TranscriptForm';
import type {
  HealthStatus,
  SubmissionDetail,
  SubmissionSummary,
} from './types/submission';

export function App() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionSummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedDetail, setSelectedDetail] = useState<SubmissionDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const loadSubmissions = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const items = await fetchSubmissions();
      setSubmissions(items);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setListError(`[${err.code}] ${err.message}`);
      } else {
        setListError('Failed to load submissions.');
      }
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    fetchHealth()
      .then(setHealth)
      .catch(() => setHealth(null));
    loadSubmissions();
  }, [loadSubmissions]);

  const handleCreated = (created: SubmissionDetail) => {
    setSubmissions((prev) => [
      {
        id: created.id,
        candidateName: created.candidateName,
        scores: created.scores,
        model: created.model,
        rubricVersion: created.rubricVersion,
        createdAt: created.createdAt,
      },
      ...prev,
    ]);
    setSelectedDetail(created);
    setDetailError(null);
  };

  const handleViewFeedback = async (id: string) => {
    setSelectedDetail(null);
    setDetailError(null);
    setLoadingDetail(true);
    try {
      const detail = await fetchSubmissionById(id);
      setSelectedDetail(detail);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setDetailError(`[${err.code}] ${err.message}`);
      } else {
        setDetailError('Failed to load feedback details.');
      }
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleCloseModal = () => {
    setSelectedDetail(null);
    setDetailError(null);
    setLoadingDetail(false);
  };

  return (
    <div className="page">
      <header className="navbar">
        <div className="navbar-inner">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              IS
            </div>
            <div>
              <h1>Interview Scoring Platform</h1>
              <p className="brand-subtitle">
                Structured LLM evaluation &amp; human-in-the-loop review dashboard
              </p>
            </div>
          </div>
          {health && (
            <div className="status-badges">
              <span className={`badge ${health.database === 'connected' ? 'badge-ok' : 'badge-warn'}`}>
                DB: {health.database}
              </span>
              <span className={`badge ${health.llmConfigured ? 'badge-ok' : 'badge-warn'}`}>
                LLM: {health.llmProvider} ({health.llmModel})
              </span>
            </div>
          )}
        </div>
      </header>

      <main className="container">
        <TranscriptForm onSuccess={handleCreated} />
        <SubmissionsTable
          submissions={submissions}
          loading={loadingList}
          error={listError}
          onViewFeedback={handleViewFeedback}
        />
      </main>

      <FeedbackModal
        submission={selectedDetail}
        loading={loadingDetail}
        error={detailError}
        onClose={handleCloseModal}
      />
    </div>
  );
}
