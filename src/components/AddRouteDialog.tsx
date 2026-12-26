import { FormEvent, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { CampusRoute } from '../types';
import { buildCustomRoute, validateCustomRouteInput } from '../utils/emissions';

interface AddRouteDialogProps {
  open: boolean;
  onClose: () => void;
  onAddRoute: (route: CampusRoute) => void;
}

export function AddRouteDialog({ open, onClose, onAddRoute }: AddRouteDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [distanceKm, setDistanceKm] = useState('5.5');
  const [busTimeMin, setBusTimeMin] = useState('22');
  const [busTransfers, setBusTransfers] = useState('0');
  const [busWalkM, setBusWalkM] = useState('400');
  const [maxGradePct, setMaxGradePct] = useState('3.5');
  const [stepFreeBus, setStepFreeBus] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  function resetForm() {
    setOrigin('');
    setDestination('');
    setDistanceKm('5.5');
    setBusTimeMin('22');
    setBusTransfers('0');
    setBusWalkM('400');
    setMaxGradePct('3.5');
    setStepFreeBus(true);
    setErrors({});
  }

  function handleClose() {
    resetForm();
    onClose();
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const payload = {
      origin,
      destination,
      distanceKm: Number(distanceKm),
      busTimeMin: Number(busTimeMin),
      busTransfers: Number(busTransfers),
      stepFreeBus,
      busWalkM: Number(busWalkM),
      maxGradePct: Number(maxGradePct),
    };
    const nextErrors = validateCustomRouteInput(payload);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    const route = buildCustomRoute(payload);
    onAddRoute(route);
    resetForm();
    onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        handleClose();
      }}
      aria-labelledby="add-route-title"
      className="w-full max-w-lg m-auto p-0 rounded-xl bg-surface border border-hairline text-ink shadow-xl"
    >
      <form onSubmit={handleSubmit} noValidate className="p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="add-route-title" className="text-lg font-bold text-ink">
              Add custom campus route
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Compare your own commute using the same emission factors and accessibility checks.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close add route dialog"
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-canvas transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-ink-secondary">Starting point</span>
            <input
              type="text"
              value={origin}
              onChange={(e) => {
                setOrigin(e.target.value);
                if (errors.origin) setErrors((prev) => ({ ...prev, origin: '' }));
              }}
              placeholder="e.g. Eastside Apartments"
              className="w-full px-3 py-2 text-sm bg-canvas border border-hairline rounded-lg text-ink"
            />
            {errors.origin && (
              <p className="text-xs text-crimson-text">{errors.origin}</p>
            )}
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-ink-secondary">Campus destination</span>
            <input
              type="text"
              value={destination}
              onChange={(e) => {
                setDestination(e.target.value);
                if (errors.destination) setErrors((prev) => ({ ...prev, destination: '' }));
              }}
              placeholder="e.g. Design Studio"
              className="w-full px-3 py-2 text-sm bg-canvas border border-hairline rounded-lg text-ink"
            />
            {errors.destination && (
              <p className="text-xs text-crimson-text">{errors.destination}</p>
            )}
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-ink-secondary">Distance (km)</span>
            <input
              type="number"
              step="0.1"
              min="0.3"
              max="60"
              value={distanceKm}
              onChange={(e) => setDistanceKm(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-hairline rounded-lg text-ink"
            />
            {errors.distanceKm && (
              <p className="text-xs text-crimson-text">{errors.distanceKm}</p>
            )}
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-ink-secondary">Bus ride (min)</span>
            <input
              type="number"
              min="5"
              max="180"
              value={busTimeMin}
              onChange={(e) => setBusTimeMin(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-hairline rounded-lg text-ink"
            />
            {errors.busTimeMin && (
              <p className="text-xs text-crimson-text">{errors.busTimeMin}</p>
            )}
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-ink-secondary">Transfers</span>
            <select
              value={busTransfers}
              onChange={(e) => setBusTransfers(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-canvas border border-hairline rounded-lg text-ink"
            >
              <option value="0">0 (direct)</option>
              <option value="1">1 transfer</option>
              <option value="2">2 transfers</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-ink-secondary">Bus walking leg (m)</span>
            <input
              type="number"
              step="50"
              min="0"
              max="5000"
              value={busWalkM}
              onChange={(e) => setBusWalkM(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-hairline rounded-lg text-ink"
            />
            {errors.busWalkM && (
              <p className="text-xs text-crimson-text">{errors.busWalkM}</p>
            )}
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-ink-secondary">Max hill grade (%)</span>
            <input
              type="number"
              step="0.5"
              min="0"
              max="25"
              value={maxGradePct}
              onChange={(e) => setMaxGradePct(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-hairline rounded-lg text-ink"
            />
            {errors.maxGradePct && (
              <p className="text-xs text-crimson-text">{errors.maxGradePct}</p>
            )}
          </label>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium text-ink-secondary cursor-pointer select-none">
          <input
            type="checkbox"
            checked={stepFreeBus}
            onChange={(e) => setStepFreeBus(e.target.checked)}
            className="w-4 h-4 accent-transit rounded"
          />
          Bus stops and boarding are step-free
        </label>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-hairline">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 text-sm font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 text-sm font-semibold text-white bg-transit hover:bg-transit-hover rounded-lg transition-colors cursor-pointer"
          >
            Save route
          </button>
        </div>
      </form>
    </dialog>
  );
}
