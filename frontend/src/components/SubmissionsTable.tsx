import { useMemo, useState } from 'react';
import type { SubmissionSummary } from '../types/submission';

interface SubmissionsTableProps {
  submissions: SubmissionSummary[];
  loading: boolean;
  error: string | null;
  onViewFeedback: (id: string) => void;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  // Formula-injection protection for spreadsheet apps
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function SubmissionsTable({
  submissions,
  loading,
  error,
  onViewFeedback,
}: SubmissionsTableProps) {
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const fromMs = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : null;
    const toMs = toDate ? new Date(`${toDate}T23:59:59.999`).getTime() : null;

    return submissions.filter((s) => {
      const nameMatch =
        !q || (s.candidateName || 'Anonymous').toLowerCase().includes(q);
      if (!nameMatch) return false;

      const createdMs = new Date(s.createdAt).getTime();
      if (fromMs !== null && createdMs < fromMs) return false;
      if (toMs !== null && createdMs > toMs) return false;
      return true;
    });
  }, [submissions, search, fromDate, toDate]);

  const hasFilters = Boolean(search.trim() || fromDate || toDate);

  const handleClearFilters = () => {
    setSearch('');
    setFromDate('');
    setToDate('');
  };

  const handleExportCsv = () => {
    const header = [
      'ID',
      'Date/Time',
      'Candidate Name',
      'Communication',
      'Technical Ability',
      'Problem Solving',
      'Overall Fit',
      'Model',
      'Rubric Version',
    ];
    const rows = filtered.map((s) => [
      escapeCsvCell(s.id),
      escapeCsvCell(new Date(s.createdAt).toLocaleString()),
      escapeCsvCell(s.candidateName || 'Anonymous'),
      escapeCsvCell(s.scores.communication),
      escapeCsvCell(s.scores.technicalAbility),
      escapeCsvCell(s.scores.problemSolving),
      escapeCsvCell(s.scores.overallFit),
      escapeCsvCell(s.model),
      escapeCsvCell(s.rubricVersion),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'interview-evaluations.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="card" aria-labelledby="dashboard-heading">
      <div className="table-header">
        <div>
          <h2 id="dashboard-heading">Evaluation History ({filtered.length})</h2>
          <p className="muted">Sorted newest first. Provisional advisory scores (1–5).</p>
        </div>
        <div className="table-controls">
          <input
            id="candidateFilter"
            name="candidateFilter"
            type="search"
            aria-label="Filter by candidate name"
            placeholder="Filter by candidate..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <input
            id="fromDateFilter"
            name="fromDateFilter"
            type="date"
            aria-label="From date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
          />
          <input
            id="toDateFilter"
            name="toDateFilter"
            type="date"
            aria-label="To date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
          />
          {hasFilters && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleClearFilters}
            >
              Clear
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
          >
            Export CSV
          </button>
        </div>
      </div>

      {loading && <p className="muted">Loading submissions...</p>}
      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {!loading && !error && filtered.length === 0 && (
        <p className="muted">
          {hasFilters
            ? 'No evaluations match the active filters.'
            : 'No evaluations found yet. Submit a transcript above to begin.'}
        </p>
      )}

      {!loading && filtered.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date / Time</th>
                <th>Candidate</th>
                <th>Comm.</th>
                <th>Tech.</th>
                <th>Problem-Solving</th>
                <th>Overall Fit</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id}>
                  <td>{new Date(item.createdAt).toLocaleString()}</td>
                  <td>{item.candidateName || <span className="muted">Anonymous</span>}</td>
                  <td>
                    <span className="score-pill">{item.scores.communication}/5</span>
                  </td>
                  <td>
                    <span className="score-pill">{item.scores.technicalAbility}/5</span>
                  </td>
                  <td>
                    <span className="score-pill">{item.scores.problemSolving}/5</span>
                  </td>
                  <td>
                    <span className="score-pill score-pill-strong">
                      {item.scores.overallFit}/5
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => onViewFeedback(item.id)}
                    >
                      View Feedback
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
