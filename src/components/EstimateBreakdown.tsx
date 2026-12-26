import { AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import { MODE_META } from '../data/routes';
import { ModeEvaluation, TripScope } from '../types';
import { formatCurrency, formatEmissions, getScopeLabel } from '../utils/emissions';

interface EstimateBreakdownProps {
  mode: ModeEvaluation;
  privateBaseline: ModeEvaluation;
  scope: TripScope;
  onEditFactors: () => void;
}

export function EstimateBreakdown({
  mode,
  privateBaseline,
  scope,
  onEditFactors,
}: EstimateBreakdownProps) {
  const meta = MODE_META[mode.mode];
  const scopeText = getScopeLabel(scope);
  const deltaG = mode.emissionsDisplayG - privateBaseline.emissionsDisplayG;
  const deltaCost = mode.costDisplay - privateBaseline.costDisplay;

  return (
    <section
      aria-labelledby="estimate-heading"
      className="bg-surface border border-hairline rounded-xl p-5 flex flex-col gap-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-ink-muted">Estimate breakdown</p>
          <h3 id="estimate-heading" className="text-lg font-bold text-ink mt-0.5">
            {meta.name} · {mode.serviceName}
          </h3>
        </div>
        <button
          type="button"
          onClick={onEditFactors}
          className="text-xs font-semibold text-transit hover:text-transit-hover underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Edit factors
        </button>
      </div>

      {/* Verdict banner without thick left accent border */}
      <div
        className={`rounded-lg px-3.5 py-3 text-sm flex items-start gap-2.5 border ${
          mode.status === 'recommended'
            ? 'bg-transit-soft/70 border-transit/20 text-transit'
            : mode.status === 'impractical'
            ? 'bg-crimson-soft/70 border-crimson-text/20 text-crimson-text'
            : mode.status === 'tradeoff'
            ? 'bg-amber-soft/70 border-amber-text/20 text-amber-text'
            : 'bg-surface-subtle border-hairline text-ink-secondary'
        }`}
      >
        {mode.status === 'recommended' && (
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        )}
        {mode.status === 'impractical' && (
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        )}
        {mode.status === 'tradeoff' && (
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        )}
        {mode.status === 'practical' && (
          <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        )}
        <div className="space-y-1">
          <p className="font-semibold">
            {mode.status === 'recommended'
              ? 'Lowest-emission practical option'
              : mode.status === 'impractical'
              ? 'Impractical under current constraints'
              : mode.status === 'tradeoff'
              ? 'Feasible with trade-offs'
              : 'Practical option'}
          </p>
          {mode.reasons.map((r) => (
            <p key={r} className="text-xs leading-relaxed">
              {r}
            </p>
          ))}
          {mode.warnings.map((w) => (
            <p key={w} className="text-xs leading-relaxed">
              {w}
            </p>
          ))}
          {mode.reasons.length === 0 && mode.warnings.length === 0 && (
            <p className="text-xs leading-relaxed">
              Meets selected accessibility, walking distance, transfer, and travel time limits.
            </p>
          )}
        </div>
      </div>

      {/* Exact formula calculation */}
      <div className="border-t border-hairline pt-4">
        <p className="text-xs font-medium text-ink-muted mb-2">Per-trip emissions calculation</p>
        <div className="bg-canvas rounded-lg px-3.5 py-2.5 font-mono text-xs text-ink tabular-nums overflow-x-auto">
          {mode.formulaExpression}
        </div>
        <ul className="mt-3 space-y-1.5 text-xs text-ink-secondary leading-relaxed">
          {mode.formulaSteps.map((step) => (
            <li key={step} className="flex items-start gap-2">
              <span aria-hidden="true" className="text-ink-muted mt-0.5">
                ·
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Comparison against solo private vehicle */}
      <div className="grid grid-cols-2 gap-4 border-t border-hairline pt-4">
        <div>
          <p className="text-xs text-ink-muted">CO₂e ({scopeText})</p>
          <p className="text-xl font-bold font-mono tabular-nums text-ink mt-0.5">
            {formatEmissions(mode.emissionsDisplayG)}
          </p>
          <p className="text-xs text-ink-secondary tabular-nums mt-0.5">
            {mode.mode === 'private'
              ? 'Reference baseline'
              : deltaG <= 0
              ? `${formatEmissions(Math.abs(deltaG))} less than private`
              : `${formatEmissions(deltaG)} more than private`}
          </p>
        </div>
        <div>
          <p className="text-xs text-ink-muted">Est. cost ({scopeText})</p>
          <p className="text-xl font-bold font-mono tabular-nums text-ink mt-0.5">
            {formatCurrency(mode.costDisplay)}
          </p>
          <p className="text-xs text-ink-secondary tabular-nums mt-0.5">
            {mode.mode === 'private'
              ? 'Fuel + parking'
              : deltaCost <= 0
              ? `Saves ${formatCurrency(Math.abs(deltaCost))}`
              : `+${formatCurrency(deltaCost)} vs private`}
          </p>
        </div>
      </div>

      {/* Context & caveat */}
      <div className="border-t border-hairline pt-3.5 text-xs text-ink-muted leading-relaxed space-y-1.5">
        <p>
          <strong className="font-semibold text-ink-secondary">Caveat:</strong> {mode.caveatNote}
        </p>
        <p>
          <strong className="font-semibold text-ink-secondary">When impractical:</strong>{' '}
          {mode.impracticalScenarioHint}
        </p>
      </div>
    </section>
  );
}
