import React, { useRef, useState } from 'react';
import { submitTranscript, ApiClientError } from '../api/client';
import type { SubmissionDetail } from '../types/submission';

interface TranscriptFormProps {
  onSuccess: (created: SubmissionDetail) => void;
}

const MIN_CHARS = 10;
const MAX_CHARS = 100_000;
const MAX_FILE_BYTES = 100_000;
const MAX_CANDIDATE_NAME_CHARS = 120;

function formatUserFriendlyError(err: unknown): string {
  if (!(err instanceof ApiClientError)) {
    return 'Unable to reach the evaluation service. Please check your connection and try again.';
  }

  switch (err.code) {
    case 'INVALID_INPUT':
      return `Validation error: ${err.message}`;
    case 'PROVIDER_ERROR':
      return `LLM service unavailable: ${err.message} Your transcript has been preserved so you can retry.`;
    case 'INVALID_MODEL_OUTPUT':
      return `Evaluation format error: ${err.message} Your transcript has been preserved so you can retry.`;
    case 'DATABASE_ERROR':
      return `Storage error: ${err.message} Your transcript has been preserved so you can retry.`;
    default:
      return err.message;
  }
}

export function TranscriptForm({ onSuccess }: TranscriptFormProps) {
  const [candidateName, setCandidateName] = useState('');
  const [transcript, setTranscript] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetFileInput = () => {
    setFileName(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setValidationError(null);
    setSubmitError(null);
    setSuccessMessage(null);

    const file = e.target.files?.[0];
    if (!file) return;

    const isTxtExtension = file.name.toLowerCase().endsWith('.txt');
    const isPlainMime = !file.type || file.type === 'text/plain';
    if (!isTxtExtension || !isPlainMime) {
      setValidationError(
        `Unsupported file "${file.name}". Only plain-text (.txt) files are accepted.`
      );
      resetFileInput();
      return;
    }

    if (file.size === 0) {
      setValidationError(`The file "${file.name}" is empty. Please choose a non-empty .txt file.`);
      resetFileInput();
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setValidationError(
        `The file "${file.name}" is too large (${Math.ceil(file.size / 1024)} KB). Maximum allowed size is 100 KB.`
      );
      resetFileInput();
      return;
    }

    try {
      const text = await file.text();
      if (text.trim().length === 0) {
        setValidationError(
          `The file "${file.name}" contains only whitespace. Please provide interview text.`
        );
        resetFileInput();
        return;
      }
      if (text.trim().length > MAX_CHARS) {
        setValidationError(
          `The file "${file.name}" exceeds the ${MAX_CHARS.toLocaleString()}-character limit.`
        );
        resetFileInput();
        return;
      }
      setTranscript(text);
      setFileName(file.name);
    } catch {
      setValidationError(`Could not read "${file.name}". Please ensure it is a valid UTF-8 .txt file.`);
      resetFileInput();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setValidationError(null);
    setSubmitError(null);
    setSuccessMessage(null);

    const trimmedName = candidateName.trim();
    if (trimmedName.length > MAX_CANDIDATE_NAME_CHARS) {
      setValidationError(
        `Candidate name must be ${MAX_CANDIDATE_NAME_CHARS} characters or fewer.`
      );
      return;
    }

    const trimmedTranscript = transcript.trim();
    if (trimmedTranscript.length === 0) {
      setValidationError('Transcript cannot be empty or whitespace only.');
      return;
    }

    if (trimmedTranscript.length < MIN_CHARS) {
      setValidationError(
        `Transcript is too short (${trimmedTranscript.length} characters). Please enter at least ${MIN_CHARS} non-whitespace characters.`
      );
      return;
    }

    if (trimmedTranscript.length > MAX_CHARS) {
      setValidationError(
        `Transcript exceeds the maximum limit of ${MAX_CHARS.toLocaleString()} characters.`
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await submitTranscript({
        candidateName: trimmedName || undefined,
        transcript: trimmedTranscript,
      });
      setSuccessMessage(
        `Evaluation complete and saved for ${created.candidateName || 'Anonymous Candidate'}.`
      );
      setCandidateName('');
      setTranscript('');
      resetFileInput();
      onSuccess(created);
    } catch (err) {
      // Transcript and candidateName are intentionally preserved on failure
      setSubmitError(formatUserFriendlyError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const charCount = transcript.trim().length;

  return (
    <section className="card" aria-labelledby="submit-heading">
      <h2 id="submit-heading">Evaluate Interview Transcript</h2>
      <p className="muted">
        Upload a <code>.txt</code> transcript (max 100 KB) or paste text below. Scores are
        AI-generated advisory feedback; human review is required.
      </p>

      <form onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="candidateName">Candidate Name (optional)</label>
          <input
            id="candidateName"
            name="candidateName"
            type="text"
            maxLength={MAX_CANDIDATE_NAME_CHARS}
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
            name="transcriptFile"
            type="file"
            accept=".txt,text/plain"
            onChange={handleFileChange}
            disabled={isSubmitting}
          />
          {fileName && <span className="file-tag">Loaded file: {fileName}</span>}
        </div>

        <div className="field">
          <div className="label-row">
            <label htmlFor="transcriptText">Interview Transcript *</label>
            <span className="char-count" aria-live="polite">
              {charCount.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters
            </span>
          </div>
          <textarea
            id="transcriptText"
            name="transcriptText"
            rows={8}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Paste synthetic interview transcript here (minimum 10 characters)..."
            disabled={isSubmitting}
            aria-invalid={Boolean(validationError)}
            required
          />
        </div>

        {isSubmitting && (
          <div className="loading-banner" role="status" aria-live="polite">
            <span className="spinner" aria-hidden="true" />
            <span>Evaluating transcript with LLM and saving results... Please wait.</span>
          </div>
        )}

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
            {isSubmitting ? 'Evaluating...' : 'Score Transcript'}
          </button>
        </div>
      </form>
    </section>
  );
}
