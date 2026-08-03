import './ProbabilityChart.css';

const LABEL_ORDER = ['no dr', 'mild', 'moderate', 'severe', 'proliferative'];

// Light to dark ramp, one neutral hue only, encodes severity order rather
// than identity. A 1px ink stroke keeps every bar visible against the dark
// card surface even where the fill itself is nearly black.
const RAMP = ['#e9e9e7', '#c3c3bf', '#9b9b96', '#6d6d68', '#403f3b'];

function formatLabel(label) {
  return label
    .split(' ')
    .map(w => (w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(' ');
}

export default function ProbabilityChart({ probabilities, predictedLabel }) {
  const maxValue = Math.max(...Object.values(probabilities), 0.01);
  const scaleMax = Math.min(1, Math.max(0.5, maxValue * 1.25));

  return (
    <div className="prob-chart">
      <div className="prob-chart__plot">
        <div className="prob-chart__gridlines" aria-hidden="true">
          <span style={{ bottom: '100%' }} />
          <span style={{ bottom: `${(0.5 / scaleMax) * 100}%` }} />
          <span style={{ bottom: '0%' }} />
        </div>
        {LABEL_ORDER.map((label, i) => {
          const value = probabilities[label] ?? 0;
          const heightPct = Math.max((value / scaleMax) * 100, value > 0 ? 2 : 0);
          const isPredicted = label === predictedLabel;
          return (
            <div className="prob-chart__col" key={label}>
              {value >= 0.05 && (
                <span
                  className="prob-chart__value"
                  style={{ bottom: `calc(${heightPct}% + 6px)` }}
                >
                  {Math.round(value * 100)}%
                </span>
              )}
              <div
                className={`prob-chart__bar${isPredicted ? ' prob-chart__bar--selected' : ''}`}
                style={{ height: `${heightPct}%`, background: RAMP[i] }}
                title={`${formatLabel(label)}: ${(value * 100).toFixed(1)}%`}
                role="img"
                aria-label={`${formatLabel(label)}, ${(value * 100).toFixed(1)} percent likelihood`}
              />
            </div>
          );
        })}
      </div>
      <div className="prob-chart__axis">
        {LABEL_ORDER.map(label => (
          <span
            key={label}
            className={`prob-chart__axis-label${label === predictedLabel ? ' prob-chart__axis-label--selected' : ''}`}
          >
            {formatLabel(label)}
          </span>
        ))}
      </div>
    </div>
  );
}
