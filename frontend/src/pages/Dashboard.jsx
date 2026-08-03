import { useEffect, useMemo, useState } from 'react';
import SpecularButton from '../components/SpecularButton';
import ProbabilityChart from '../components/ProbabilityChart';
import Modal from '../components/Modal';
import { listScans, imageUrl, ApiError } from '../api';
import './Scan.css';
import './Dashboard.css';

function formatLabel(label) {
  if (!label) return '';
  return label
    .split(' ')
    .map(w => (w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(' ');
}

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return iso;
  }
}

function scanTitle(scan) {
  const parts = [scan.patient_name, `DOB ${scan.date_of_birth}`];
  if (scan.patient_note) parts.push(scan.patient_note);
  return parts.join(', ');
}

export default function Dashboard() {
  const [scans, setScans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [sortDir, setSortDir] = useState('recent');
  const [selected, setSelected] = useState(null);

  const load = () => {
    setLoading(true);
    setError(null);
    listScans()
      .then(setScans)
      .catch(err => setError(err instanceof ApiError ? err.message : 'Could not load past scans.'))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const stats = useMemo(() => {
    const total = scans.length;
    const overridden = scans.filter(s => s.has_override).length;
    const counts = {};
    scans.forEach(s => {
      const label = s.has_override ? s.override_label : s.predicted_label;
      counts[label] = (counts[label] || 0) + 1;
    });
    let topLabel = null;
    let topCount = 0;
    Object.entries(counts).forEach(([label, count]) => {
      if (count > topCount) {
        topLabel = label;
        topCount = count;
      }
    });
    return { total, overridden, topLabel, topCount };
  }, [scans]);

  const visibleScans = useMemo(() => {
    let result = scans;
    const q = search.trim().toLowerCase();
    if (q) {
      result = result.filter(s => s.patient_name.toLowerCase().includes(q));
    }
    result = [...result];
    if (sortDir === 'name-asc') {
      result.sort((a, b) => a.patient_name.localeCompare(b.patient_name));
    } else if (sortDir === 'name-desc') {
      result.sort((a, b) => b.patient_name.localeCompare(a.patient_name));
    } else {
      result.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }
    return result;
  }, [scans, search, sortDir]);

  return (
    <div className="dashboard">
      {!loading && !error && (
        <div className="dashboard__stats">
          <div className="card dashboard__stat">
            <span className="dashboard__stat-label">Total scans</span>
            <span className="dashboard__stat-value">{stats.total}</span>
          </div>
          <div className="card dashboard__stat">
            <span className="dashboard__stat-label">Overridden by reviewer</span>
            <span className="dashboard__stat-value">{stats.overridden}</span>
          </div>
          <div className="card dashboard__stat">
            <span className="dashboard__stat-label">Most common grade</span>
            <span className="dashboard__stat-value dashboard__stat-value--text">
              {stats.topLabel ? formatLabel(stats.topLabel) : 'None yet'}
            </span>
            {stats.topLabel && (
              <span className="dashboard__stat-sub">
                {stats.topCount} of {stats.total} scans
              </span>
            )}
          </div>
        </div>
      )}

      <div className="card dashboard__toolbar">
        <div className="scan__field dashboard__search">
          <label className="field-label" htmlFor="search">Search by patient name</label>
          <input
            id="search"
            type="text"
            placeholder="Start typing a name"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <div className="scan__field">
          <label className="field-label" htmlFor="sort">Sort by</label>
          <select id="sort" value={sortDir} onChange={e => setSortDir(e.target.value)}>
            <option value="recent">Most recent first</option>
            <option value="name-asc">Patient name, A to Z</option>
            <option value="name-desc">Patient name, Z to A</option>
          </select>
        </div>
        <SpecularButton
          size="sm"
          tint="#ffffff"
          tintOpacity={0.04}
          textColor="#f5f5f4"
          baseColor="#6b6b68"
          onClick={load}
        >
          Refresh
        </SpecularButton>
      </div>

      {loading && (
        <div className="card dashboard__status">
          <span className="spinner" aria-hidden="true" />
          <span>Loading past scans</span>
        </div>
      )}

      {!loading && error && (
        <div className="error-banner" role="alert">
          <span className="error-banner__icon" aria-hidden="true">!</span>
          <span>{error}</span>
        </div>
      )}

      {!loading && !error && visibleScans.length === 0 && (
        <div className="card dashboard__status">
          <span>
            {scans.length === 0
              ? 'No scans yet. Run one from the Scan tab and it will show up here.'
              : 'No scans match that search.'}
          </span>
        </div>
      )}

      {!loading && !error && visibleScans.length > 0 && (
        <div className="dashboard__grid">
          {visibleScans.map(scan => (
            <button
              key={scan.id}
              className="card dashboard__card"
              onClick={() => setSelected(scan)}
            >
              <div className="dashboard__card-top">
                <span className="dashboard__patient">{scan.patient_name}</span>
                <span className="dashboard__date">{formatDate(scan.created_at)}</span>
              </div>
              <span className="dashboard__dob">Date of birth: {scan.date_of_birth}</span>
              {scan.patient_note && (
                <span className="dashboard__note">{scan.patient_note}</span>
              )}
              <div className="dashboard__result-row">
                <span className="dashboard__badge">{formatLabel(scan.predicted_label)}</span>
                {scan.has_override && (
                  <span className="dashboard__badge dashboard__badge--override">
                    Overridden: {formatLabel(scan.override_label)}
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}

      {selected && (
        <Modal onClose={() => setSelected(null)} labelledBy="scan-detail-title">
          <div className="dashboard__detail">
            <div className="dashboard__detail-header">
              <h2 id="scan-detail-title">{scanTitle(selected)}</h2>
              <SpecularButton
                size="sm"
                tint="#ffffff"
                tintOpacity={0.04}
                textColor="#f5f5f4"
                baseColor="#6b6b68"
                onClick={() => setSelected(null)}
              >
                Close
              </SpecularButton>
            </div>

            <p className="dashboard__detail-meta">
              Scan performed {formatDate(selected.created_at)}
            </p>

            <div className="scan__images">
              <div className="scan__image-col">
                <span className="field-label">Uploaded photo</span>
                <img
                  className="scan__result-image"
                  src={imageUrl(selected.image_url)}
                  alt="Uploaded retinal fundus photo for this scan"
                />
              </div>
              {selected.gradcam_url && (
                <div className="scan__image-col">
                  <span className="field-label">Where the model focused</span>
                  <img
                    className="scan__result-image"
                    src={imageUrl(selected.gradcam_url)}
                    alt="Grad-CAM heatmap of the ordinal model's focus"
                  />
                </div>
              )}
            </div>

            <h3 className="dashboard__detail-label">{formatLabel(selected.predicted_label)}</h3>
            <p className="dashboard__detail-confidence">
              Model confidence: <strong>{Math.round(selected.confidence * 100)}%</strong>
            </p>

            <ProbabilityChart
              probabilities={selected.probabilities}
              predictedLabel={selected.predicted_label}
            />

            {selected.has_override && (
              <div className="dashboard__override">
                <span className="scan__eyebrow">Overridden by reviewer</span>
                <p>
                  Reassigned to <strong>{formatLabel(selected.override_label)}</strong>
                  {selected.override_at ? ` on ${formatDate(selected.override_at)}` : ''}.
                </p>
                <p className="scan__override-note">"{selected.override_note}"</p>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
