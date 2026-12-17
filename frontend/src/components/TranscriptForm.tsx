import React, { useRef, useState } from 'react';
import { submitTranscript, ApiClientError } from '../api/client';
import type { SubmissionDetail } from '../types/submission';

interface TranscriptFormProps {
  onSuccess: (created: SubmissionDetail) => void;
}

const MIN_CHARS = 10;

export function TranscriptForm({ onSuccess }: TranscriptFormProps) {
  const [candidateName, setCandidateName] = useState('');
  const [transcript, setTranscript] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setValidationError(null);
    setSubmitError(null);
    setSuccessMessage(null);

    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.txt') && file.type !== 'text/plain') {
      setValidationError('Please upload a plain-text (.txt) file.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    try {
      const text = await file.text();
      setTranscript(text);
      setFileName(file.name);
    } catch {
      setValidationError('Could not read the selected file.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setValidationError(null);
    setSubmitError(null);
    setSuccessMessage(null);

    const trimmedTranscript = transcript.trim();
    if (trimmedTranscript.length < MIN_CHARS) {
      setValidationError(
        `Please provide an interview transcript of at least ${MIN_CHARS} characters.`
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await submitTranscript({
        candidateName: candidateName.trim() || undefined,
        transcript: trimmedTranscript,
      });
      setSuccessMessage(
        `Evaluation saved for ${created.candidateName || 'Anonymous Candidate'}.`
      );
      setCandidateName('');
      setTranscript('');
      setFileName(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      onSuccess(created);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setSubmitError(`[${err.code}] ${err.message}`);
      } else {
        setSubmitError('Unexpected error while evaluating transcript.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="card" aria-labelledby="submit-heading">
      <h2 id="submit-heading">Evaluate Interview Transcript</h2>
      <p className="muted">
        Upload a <code>.txt</code> transcript or paste text below. Scores are AI-generated
        advisory feedback; human review is required.
      </p>

      <form onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="candidateName">Candidate Name (optional)</label>
          <input
            id="candidateName"
            type="text"
            maxLength={120}
            value={candidateName}
            onChange={(e) => setCandidateName(e.target.value)}
            placeholder="e.g., Synthetic Candidate A"
            disabled={isSubmitting}
          />
        </div>

        <div className="field">
          <label htmlFor="transcriptFile">Upload Plain-Text Transcript (.txt)</label>
          <input
            ref={fileInputRef}
            id="transcriptFile"
            type="file"
            accept=".txt,text/plain"
            onChange={handleFileChange}
            disabled={isSubmitting}
          />
          {fileName && <span className="file-tag">Loaded: {fileName}</span>}
        </div>

        <div className="field">
          <label htmlFor="transcriptText">Interview Transcript *</label>
          <textarea
            id="transcriptText"
            rows={8}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Paste synthetic interview transcript here..."
            disabled={isSubmitting}
            required
          />
        </div>

        {validationError && (
          <div className="alert alert-error" role="alert">
            {validationError}
          </div>
        )}

        {submitError && (
          <div className="alert alert-error" role="alert">
            {submitError}
          </div>
        )}

        {successMessage && (
          <div className="alert alert-success" role="status">
            {successMessage}
          </div>
        )}

        <div className="actions">
          <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
            {isSubmitting ? 'Evaluating with LLM...' : 'Score Transcript'}
          </button>
        </div>
      </form>
    </section>
  );
}
