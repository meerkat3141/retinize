import { useEffect, useRef, useState } from 'react';
import SpecularButton from '../components/SpecularButton';
import ProbabilityChart from '../components/ProbabilityChart';
import { createScan, overrideScan, imageUrl, ApiError } from '../api';
import { useConfig } from '../ConfigContext';
import './Scan.css';

function formatLabel(label) {
  return label
    .split(' ')
    .map(w => (w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(' ');
}

const EMPTY_FORM = { patientName: '', dateOfBirth: '', patientNote: '' };

export default function Scan() {
  const { labels, descriptions } = useConfig();

  const [form, setForm] = useState(EMPTY_FORM);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [formError, setFormError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [scan, setScan] = useState(null);

  const [reviewOpen, setReviewOpen] = useState(false);
  const [overrideLabel, setOverrideLabel] = useState('');
  const [overrideNote, setOverrideNote] = useState('');
  const [overrideSubmitting, setOverrideSubmitting] = useState(false);
  const [overrideError, setOverrideError] = useState(null);

  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const handleFileChange = e => {
    const chosen = e.target.files?.[0] ?? null;
    setFile(chosen);
  };

  const handleSubmit = async e => {
    e.preventDefault();
    setFormError(null);

    if (!form.patientName.trim()) {
      setFormError('Please enter the patient name.');
      return;
    }
    if (!form.dateOfBirth) {
      setFormError('Please enter the patient date of birth.');
      return;
    }
    if (!file) {
      setFormError('Please upload a retinal fundus photo.');
      return;
    }

    setSubmitting(true);
    setScan(null);
    setReviewOpen(false);
    try {
      const created = await createScan({
        patientName: form.patientName.trim(),
        dateOfBirth: form.dateOfBirth,
        patientNote: form.patientNote.trim(),
        imageFile: file
      });
      setScan(created);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const startNewScan = () => {
    setForm(EMPTY_FORM);
    setFile(null);
    setScan(null);
    setFormError(null);
    setReviewOpen(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const openReview = () => {
    setOverrideLabel(scan.predicted_label);
    setOverrideNote('');
    setOverrideError(null);
    setReviewOpen(true);
  };

  const submitOverride = async e => {
    e.preventDefault();
    if (!overrideNote.trim()) {
      setOverrideError('Please explain why you are overriding this result.');
      return;
    }
    setOverrideSubmitting(true);
    setOverrideError(null);
    try {
      const updated = await overrideScan(scan.id, {
        overrideLabel,
        overrideNote: overrideNote.trim()
      });
      setScan(updated);
      setReviewOpen(false);
    } catch (err) {
      setOverrideError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setOverrideSubmitting(false);
    }
  };

  return (
    <div className="scan">
      <form className="card scan__form" onSubmit={handleSubmit}>
        <h2 className="scan__section-title">Patient and scan details</h2>

        <div className="scan__row">
          <div className="scan__field">
            <label className="field-label" htmlFor="patientName">Patient name</label>
            <input
              id="patientName"
              type="text"
              placeholder="e.g. Jane Doe"
              value={form.patientName}
              onChange={e => setForm({ ...form, patientName: e.target.value })}
            />
          </div>
          <div className="scan__field">
            <label className="field-label" htmlFor="dateOfBirth">Date of birth</label>
            <input
              id="dateOfBirth"
              type="date"
              value={form.dateOfBirth}
              onChange={e => setForm({ ...form, dateOfBirth: e.target.value })}
            />
          </div>
        </div>

        <div className="scan__field">
          <label className="field-label" htmlFor="patientNote">Additional notes (optional)</label>
          <textarea
            id="patientNote"
            rows={3}
            placeholder="e.g. referring clinician, reason for visit, relevant history"
            value={form.patientNote}
            onChange={e => setForm({ ...form, patientNote: e.target.value })}
          />
        </div>

        <div className="scan__field">
          <label className="field-label" htmlFor="image">Retinal fundus photo</label>
          <input
            id="image"
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
          />
          <p className="field-hint">
            Upload a colour fundus photograph, the kind taken by a retinal camera during
            an eye exam. JPG, PNG, BMP, TIFF or WEBP.
          </p>
          {previewUrl && (
            <img className="scan__preview" src={previewUrl} alt="Selected fundus photo preview" />
          )}
        </div>

        {formError && (
          <div className="error-banner" role="alert">
            <span className="error-banner__icon" aria-hidden="true">!</span>
            <span>{formError}</span>
          </div>
        )}

        <div className="scan__actions">
          <SpecularButton
            type="submit"
            size="md"
            tint="#ffffff"
            tintOpacity={0.92}
            textColor="#111110"
            baseColor="#c9c9c6"
            disabled={submitting}
          >
            {submitting && <span className="spinner" aria-hidden="true" />}
            {submitting ? 'Analysing image, please wait' : 'Analyse image'}
          </SpecularButton>
        </div>
      </form>

      {scan && (
        <div className="card scan__result">
          <div className="scan__result-header">
            <span className="scan__eyebrow">Combined model result</span>
            <SpecularButton
              size="sm"
              tint="#ffffff"
              tintOpacity={0.04}
              textColor="#f5f5f4"
              baseColor="#6b6b68"
              onClick={startNewScan}
            >
              Start a new scan
            </SpecularButton>
          </div>

          <div className="scan__images">
            <div className="scan__image-col">
              <span className="field-label">Uploaded photo</span>
              <img className="scan__result-image" src={imageUrl(scan.image_url)} alt="Uploaded fundus photo" />
            </div>
            {scan.gradcam_url && (
              <div className="scan__image-col">
                <span className="field-label">Where the model focused</span>
                <img
                  className="scan__result-image"
                  src={imageUrl(scan.gradcam_url)}
                  alt="Grad-CAM heatmap of the ordinal model's focus"
                />
                <p className="field-hint">
                  Highlights the regions the ordinal model weighted most heavily,
                  warmer colours mean more influence on its result.
                </p>
              </div>
            )}
          </div>

          <h2 className="scan__result-label">{formatLabel(scan.predicted_label)}</h2>
          <p className="scan__result-description">
            {descriptions[scan.predicted_label] || ''}
          </p>
          <p className="scan__result-confidence">
            Model confidence: <strong>{Math.round(scan.confidence * 100)}%</strong>
          </p>

          <ProbabilityChart probabilities={scan.probabilities} predictedLabel={scan.predicted_label} />

          {scan.has_override && (
            <div className="scan__override-summary">
              <span className="scan__eyebrow">Overridden by reviewer</span>
              <p>
                Reassigned to <strong>{formatLabel(scan.override_label)}</strong>.
              </p>
              <p className="scan__override-note">"{scan.override_note}"</p>
            </div>
          )}

          {!reviewOpen && (
            <div className="scan__actions">
              <SpecularButton
                size="sm"
                tint="#ffffff"
                tintOpacity={0.04}
                textColor="#f5f5f4"
                baseColor="#6b6b68"
                onClick={openReview}
              >
                {scan.has_override ? 'Change the override' : 'Review and override'}
              </SpecularButton>
            </div>
          )}

          {reviewOpen && (
            <form className="scan__review" onSubmit={submitOverride}>
              <h3>Override this classification</h3>
              <p className="field-hint">
                Use this if a clinician reviewing the image disagrees with the model's
                grade. Choose the correct grade and explain why.
              </p>

              <div className="scan__field">
                <label className="field-label" htmlFor="overrideLabel">Correct severity grade</label>
                <select
                  id="overrideLabel"
                  value={overrideLabel}
                  onChange={e => setOverrideLabel(e.target.value)}
                >
                  {labels.map(label => (
                    <option key={label} value={label}>{formatLabel(label)}</option>
                  ))}
                </select>
              </div>

              <div className="scan__field">
                <label className="field-label" htmlFor="overrideNote">Reason for override</label>
                <textarea
                  id="overrideNote"
                  rows={3}
                  placeholder="e.g. image shows microaneurysms consistent with mild NPDR that the model missed"
                  value={overrideNote}
                  onChange={e => setOverrideNote(e.target.value)}
                />
              </div>

              {overrideError && (
                <div className="error-banner" role="alert">
                  <span className="error-banner__icon" aria-hidden="true">!</span>
                  <span>{overrideError}</span>
                </div>
              )}

              <div className="scan__actions">
                <SpecularButton
                  type="submit"
                  size="sm"
                  tint="#ffffff"
                  tintOpacity={0.92}
                  textColor="#111110"
                  baseColor="#c9c9c6"
                  disabled={overrideSubmitting}
                >
                  {overrideSubmitting && <span className="spinner" aria-hidden="true" />}
                  {overrideSubmitting ? 'Saving' : 'Confirm override'}
                </SpecularButton>
                <SpecularButton
                  type="button"
                  size="sm"
                  tint="#ffffff"
                  tintOpacity={0}
                  textColor="#b3b3b0"
                  baseColor="#6b6b68"
                  onClick={() => setReviewOpen(false)}
                  disabled={overrideSubmitting}
                >
                  Cancel
                </SpecularButton>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
