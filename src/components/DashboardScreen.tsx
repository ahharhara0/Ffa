import { useState } from 'react';
import {
  Activity,
  BookmarkCheck,
  Check,
  Clock,
  Copy,
  Cpu,
  Gauge,
  HardDrive,
  Hash,
  Percent,
  Play,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Trash2,
} from 'lucide-react';
import type {
  AutoSaveIntervalSeconds,
  ScanCheckpoint,
  ScanSessionState,
} from '../domain/models';
import type { ConfigureFormState } from '../domain/formState';

interface DashboardScreenProps {
  session: ScanSessionState;
  form: ConfigureFormState;
  savedCheckpoint: ScanCheckpoint | null;
  autoSaveIntervalSeconds: AutoSaveIntervalSeconds;
  onStartScan: () => void;
  onStopScan: () => void;
  onClearMatch: () => void;
  onOpenConfigure: () => void;
  onResumeCheckpoint: () => void;
  onDiscardCheckpoint: () => void;
  onManualSaveCheckpoint: () => void;
  onAutoSaveIntervalChange: (seconds: AutoSaveIntervalSeconds) => void;
}

function formatDuration(millis: number): string {
  const totalSec = Math.floor(millis / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function formatCompactHex(hex: string): string {
  if (!hex) return '—';
  if (hex.length <= 22) return hex;
  return `${hex.slice(0, 10)}…${hex.slice(-10)}`;
}

function formatTimeOfDay(millis: number): string {
  return new Date(millis).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

const AUTOSAVE_INTERVALS: AutoSaveIntervalSeconds[] = [5, 10, 30, 60];

const STATUS_LABELS: Record<ScanSessionState['status'], { text: string; tone: string }> = {
  IDLE: {
    text: 'Idle',
    tone: 'text-slate-700 dark:text-slate-300',
  },
  RUNNING: {
    text: 'Running',
    tone: 'text-amber-700 dark:text-amber-400',
  },
  MATCH_FOUND: {
    text: 'Match Found',
    tone: 'text-emerald-700 dark:text-emerald-400',
  },
  COMPLETED_NO_MATCH: {
    text: 'Completed (No Match)',
    tone: 'text-slate-700 dark:text-slate-300',
  },
  STOPPED: {
    text: 'Stopped',
    tone: 'text-amber-700 dark:text-amber-400',
  },
  ERROR: {
    text: 'Error',
    tone: 'text-red-700 dark:text-red-400',
  },
};

export function DashboardScreen({
  session,
  form,
  savedCheckpoint,
  autoSaveIntervalSeconds,
  onStartScan,
  onStopScan,
  onClearMatch,
  onOpenConfigure,
  onResumeCheckpoint,
  onDiscardCheckpoint,
  onManualSaveCheckpoint,
  onAutoSaveIntervalChange,
}: DashboardScreenProps) {
  const [copiedWif, setCopiedWif] = useState(false);
  const isRunning = session.status === 'RUNNING';
  const statusMeta = STATUS_LABELS[session.status];
  const hasActiveOrFinishedTrace = isRunning || session.workerLocations.length > 0;
  const isZeroOverlapSession = session.strategy === 'ZERO_OVERLAP';
  const isRandomLike = session.strategy === 'RANDOM' || isZeroOverlapSession;
  const strategyDisplayName = isZeroOverlapSession
    ? 'Zero-Overlap'
    : session.strategy === 'RANDOM'
      ? 'Random'
      : 'Linear';
  const progressValuePercent =
    session.progressFraction !== null
      ? Math.max(0, Math.min(100, session.progressFraction * 100))
      : 0;

  const handleCopyWif = async (wif: string) => {
    try {
      await navigator.clipboard.writeText(wif);
      setCopiedWif(true);
      window.setTimeout(() => setCopiedWif(false), 2000);
    } catch {
      // Fallback ignored in restricted clipboard contexts
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Verification Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Local secp256k1 key-range verification, real-time position tracking, and persistent progress checkpoints.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>Client-only execution · Auto-saved locally · Zero key storage</span>
        </div>
      </div>

      {/* Saved Checkpoint Resume Banner */}
      {savedCheckpoint && !isRunning && (
        <section
          aria-labelledby="saved-checkpoint-heading"
          data-testid="saved-checkpoint-card"
          className="rounded-xl border border-amber-300 bg-amber-50/70 p-5 transition-colors dark:border-amber-700/70 dark:bg-amber-950/30"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <BookmarkCheck
                  className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400"
                  aria-hidden="true"
                />
                <h2
                  id="saved-checkpoint-heading"
                  className="text-sm font-semibold text-slate-900 dark:text-slate-100"
                >
                  Saved Checkpoint Available
                </h2>
              </div>
              <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                {savedCheckpoint.label} ·{' '}
                {savedCheckpoint.strategy === 'ZERO_OVERLAP'
                  ? 'Zero-Overlap'
                  : savedCheckpoint.strategy === 'RANDOM'
                    ? 'Random'
                    : 'Linear'}{' '}
                · {savedCheckpoint.workerCount} worker{savedCheckpoint.workerCount === 1 ? '' : 's'}
              </p>
              <p className="font-mono text-xs text-slate-600 tabular-nums dark:text-slate-400">
                {savedCheckpoint.keysChecked.toLocaleString()} keys checked
                {savedCheckpoint.strategy === 'RANDOM' ||
                savedCheckpoint.strategy === 'ZERO_OVERLAP'
                  ? ` · ${savedCheckpoint.visitedBucketsCount}/100 zones`
                  : ''}{' '}
                · Elapsed {formatDuration(savedCheckpoint.elapsedMillis)} · Saved{' '}
                {formatTimeOfDay(savedCheckpoint.savedAtMillis)}
              </p>
              <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                Range: 0x{formatCompactHex(savedCheckpoint.startHex)} .. 0x{formatCompactHex(savedCheckpoint.endHex)}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onResumeCheckpoint}
                data-testid="resume-checkpoint-button"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-amber-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-amber-800 whitespace-nowrap shrink-0 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Resume Progress</span>
              </button>
              <button
                type="button"
                onClick={onDiscardCheckpoint}
                data-testid="discard-checkpoint-button"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Discard</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Operation Status & Real Progress Focal Card */}
      <section
        aria-labelledby="operation-status-heading"
        className="rounded-xl border border-slate-200 bg-white p-5 transition-colors md:p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className={`h-2.5 w-2.5 rounded-full ${
                  isRunning
                    ? 'animate-pulse bg-amber-600 dark:bg-amber-400'
                    : session.status === 'MATCH_FOUND'
                      ? 'bg-emerald-600 dark:bg-emerald-400'
                      : 'bg-slate-300 dark:bg-slate-700'
                }`}
              />
              <h2
                id="operation-status-heading"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                Operation Status
              </h2>
            </div>
            <p
              className="mt-1 font-mono text-xs text-slate-600 tabular-nums dark:text-slate-400"
              data-testid="session-status-message"
            >
              {session.statusMessage}
            </p>
          </div>
          <div className="text-right">
            <span className="block text-xs text-slate-500 dark:text-slate-400">Current State</span>
            <span
              className={`text-sm font-semibold ${statusMeta.tone}`}
              data-testid="session-status-label"
            >
              {statusMeta.text}
            </span>
          </div>
        </div>

        {/* Auto-Save Checkpoint Control Bar while Running (or shows saved timestamp when stopped) */}
        {(isRunning || session.lastSavedMillis !== null) && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <Save className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
              <span className="font-mono tabular-nums" data-testid="autosave-status-text">
                Auto-save every {autoSaveIntervalSeconds}s ·{' '}
                {session.lastSavedMillis !== null
                  ? `Last saved ${formatTimeOfDay(session.lastSavedMillis)}`
                  : 'Waiting for first checkpoint'}
              </span>
            </div>

            {isRunning && (
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Auto-save interval"
                  className="inline-flex rounded-md bg-slate-200/70 p-0.5 dark:bg-slate-800"
                >
                  {AUTOSAVE_INTERVALS.map((sec) => {
                    const active = autoSaveIntervalSeconds === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onAutoSaveIntervalChange(sec)}
                        className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                        }`}
                      >
                        {sec}s
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={onManualSaveCheckpoint}
                  data-testid="save-now-button"
                  className="inline-flex min-h-[30px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Save className="h-3 w-3" aria-hidden="true" />
                  <span>Save Now</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Real Keyspace Progress & Random Search Location Bar */}
        {hasActiveOrFinishedTrace && (
          <div className="mt-5 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {isZeroOverlapSession
                  ? 'Zero-Overlap Permutation Map & Zone Progress'
                  : isRandomLike
                    ? 'Random Search Map & Zone Progress'
                    : 'Linear Verification Progress'}
              </span>
              <span
                className="font-mono font-semibold text-amber-700 tabular-nums dark:text-amber-400"
                data-testid="progress-summary-label"
              >
                {isRandomLike
                  ? `${session.visitedBucketsCount} / 100 zones (${session.visitedBucketsCount}%) · Keys ${session.progressPercentLabel}`
                  : `${session.progressPercentLabel}`}
              </span>
            </div>

            {isRandomLike ? (
              <div className="space-y-2">
                {/* 100-Zone Segmented Keyspace Map + Live Worker Markers */}
                <div
                  role="progressbar"
                  aria-label="Random keyspace zones sampled"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={session.visitedBucketsCount}
                  data-testid="random-keyspace-map"
                  className="relative h-6 w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="flex h-full w-full">
                    {(session.visitedBuckets.length > 0
                      ? session.visitedBuckets
                      : Array.from({ length: 100 }, () => 0)
                    ).map((hits, idx) => (
                      <div
                        key={idx}
                        className={`h-full flex-1 border-r border-white/20 transition-colors duration-200 last:border-r-0 dark:border-slate-900/40 ${
                          hits === 0
                            ? 'bg-transparent'
                            : hits === 1
                              ? 'bg-amber-400/75 dark:bg-amber-500/45'
                              : 'bg-amber-600 dark:bg-amber-400'
                        }`}
                      />
                    ))}
                  </div>

                  {/* Live Worker Position Needles */}
                  {session.workerLocations.map((loc) => (
                    <div
                      key={loc.workerIndex}
                      title={`Worker ${loc.workerIndex + 1}: 0x${loc.currentHex} (${(loc.positionRatio * 100).toFixed(2)}%)`}
                      className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-slate-950 transition-[left] duration-150 ease-out dark:bg-white"
                      style={{ left: `calc(${Math.max(0, Math.min(99.5, loc.positionRatio * 100))}% )` }}
                    />
                  ))}
                </div>

                {/* Smooth Real Zone Coverage Fill Bar */}
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full bg-amber-600 transition-[width] duration-200 ease-out dark:bg-amber-500"
                    style={{ width: `${Math.max(session.visitedBucketsCount > 0 ? 1 : 0, session.visitedBucketsCount)}%` }}
                  />
                </div>
              </div>
            ) : (
              <div
                role="progressbar"
                aria-label="Linear verification progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progressValuePercent)}
                data-testid="linear-progress-bar"
                className="relative h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
              >
                <div
                  className="h-full bg-amber-600 transition-[width] duration-150 ease-out dark:bg-amber-500"
                  style={{ width: `${Math.max(session.keysChecked > 0 ? 0.5 : 0, progressValuePercent)}%` }}
                />
                {session.workerLocations.map((loc) => (
                  <div
                    key={loc.workerIndex}
                    title={`Worker ${loc.workerIndex + 1}: 0x${loc.currentHex}`}
                    className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-slate-900/80 transition-[left] duration-150 ease-out dark:bg-white/90"
                    style={{ left: `${Math.max(0, Math.min(99.5, loc.positionRatio * 100))}%` }}
                  />
                ))}
              </div>
            )}

            <div className="flex items-center justify-between font-mono text-[10px] text-slate-400 dark:text-slate-500">
              <span>0%</span>
              <span>25%</span>
              <span>50%</span>
              <span>75%</span>
              <span>100%</span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
              <span className="truncate">Start: 0x{formatCompactHex(session.startHex)}</span>
              {isRandomLike && (
                <div className="flex flex-wrap items-center gap-3 font-sans text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-xs border border-slate-300 bg-slate-100 dark:border-slate-700 dark:bg-slate-950" />
                    Unvisited
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-xs bg-amber-400/75 dark:bg-amber-500/45" />
                    Sampled
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-xs bg-amber-600 dark:bg-amber-400" />
                    Dense
                  </span>
                </div>
              )}
              <span className="truncate text-right">End: 0x{formatCompactHex(session.endHex)}</span>
            </div>
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-200 pt-5 sm:grid-cols-4 dark:border-slate-800">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Keys Checked</span>
              <Hash className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            </div>
            <span
              className="mt-1.5 block font-mono text-lg font-semibold text-slate-900 tabular-nums dark:text-slate-100"
              data-testid="keys-checked-metric"
            >
              {session.keysChecked.toLocaleString()}
            </span>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Throughput</span>
              <Gauge className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            </div>
            <span className="mt-1.5 block font-mono text-lg font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {Math.round(session.keysPerSecond).toLocaleString()} k/s
            </span>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{isRandomLike ? 'Zones Covered' : 'Exact Progress'}</span>
              <Percent className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            </div>
            <span
              className="mt-1.5 block font-mono text-lg font-semibold text-slate-900 tabular-nums dark:text-slate-100"
              data-testid="exact-progress-metric"
            >
              {isRandomLike && session.workerLocations.length > 0
                ? `${session.visitedBucketsCount}%`
                : session.progressPercentLabel}
            </span>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Elapsed Time</span>
              <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            </div>
            <span className="mt-1.5 block font-mono text-lg font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {formatDuration(session.elapsedMillis)}
            </span>
          </div>
        </div>
      </section>

      {/* Live Worker Positions & Random Search Locations Panel */}
      {hasActiveOrFinishedTrace && (
        <section
          aria-labelledby="worker-locations-heading"
          data-testid="live-locations-panel"
          className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 md:p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <h2
                id="worker-locations-heading"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                {isZeroOverlapSession
                  ? 'Live Zero-Overlap Block Cursors'
                  : isRandomLike
                    ? 'Live Random Search Locations'
                    : 'Live Worker Range Cursors'}
              </h2>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {session.workerLocations.length} active worker thread{session.workerLocations.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {session.workerLocations.map((loc) => {
              const pct = (loc.positionRatio * 100).toFixed(2);
              return (
                <div
                  key={loc.workerIndex}
                  className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/70"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      Worker #{loc.workerIndex + 1}
                    </span>
                    <span className="font-mono text-slate-600 tabular-nums dark:text-slate-400">
                      {pct}% · {loc.keysChecked.toLocaleString()} keys
                    </span>
                  </div>

                  {/* Position Track */}
                  <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    {!isRandomLike && (
                      <div
                        className="absolute top-0 bottom-0 bg-amber-600/35 dark:bg-amber-500/30"
                        style={{
                          left: `${loc.sliceStartRatio * 100}%`,
                          width: `${Math.max(1, (loc.sliceEndRatio - loc.sliceStartRatio) * 100)}%`,
                        }}
                      />
                    )}
                    <div
                      className="absolute top-0 bottom-0 w-2 -translate-x-1/2 rounded-full bg-amber-600 transition-[left] duration-150 ease-out dark:bg-amber-400"
                      style={{ left: `${Math.max(1, Math.min(99, loc.positionRatio * 100))}%` }}
                    />
                  </div>

                  <div className="truncate font-mono text-[11px] text-slate-700 dark:text-slate-300">
                    0x{loc.currentHex}
                  </div>
                </div>
              );
            })}
          </div>

          {isRandomLike && session.recentRandomJumps.length > 0 && (
            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {isZeroOverlapSession ? 'Recent Permuted Block Anchors' : 'Recent Random Jump Anchors'}
              </h3>
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {session.recentRandomJumps.map((jump) => (
                  <div
                    key={jump.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-[11px] dark:border-slate-800 dark:bg-slate-950"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        W{jump.workerIndex + 1}
                      </span>{' '}
                      <span className="font-mono text-slate-600 dark:text-slate-400">
                        0x{formatCompactHex(jump.anchorHex)}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                      {(jump.positionRatio * 100).toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Transient Match Found Section */}
      {session.matchResult && (
        <section
          aria-labelledby="match-found-heading"
          data-testid="session-match-card"
          className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-6 dark:border-emerald-800 dark:bg-emerald-950/30"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2
                id="match-found-heading"
                className="text-base font-semibold text-emerald-950 dark:text-emerald-200"
              >
                Verification Match Found (Session Memory Only)
              </h2>
              <p className="mt-1 text-xs text-emerald-800 dark:text-emerald-300">
                Key material is held strictly in transient browser memory and is never written to storage or history logs.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopyWif(session.matchResult!.wifCompressed)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 whitespace-nowrap shrink-0 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              >
                {copiedWif ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Copied WIF</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    <span>Copy WIF</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onClearMatch}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-emerald-300 bg-white px-4 py-2 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 whitespace-nowrap shrink-0 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-200 dark:hover:bg-slate-800"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Clear Result</span>
              </button>
            </div>
          </div>

          <dl className="mt-4 space-y-2 border-t border-emerald-200 pt-4 text-xs dark:border-emerald-800/70">
            <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
              <dt className="w-32 shrink-0 font-medium text-emerald-900 dark:text-emerald-300">Address</dt>
              <dd className="break-all font-mono text-emerald-950 select-all dark:text-emerald-100">
                {session.matchResult.address}
              </dd>
            </div>
            <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
              <dt className="w-32 shrink-0 font-medium text-emerald-900 dark:text-emerald-300">Private Key (Hex)</dt>
              <dd className="break-all font-mono text-emerald-950 select-all dark:text-emerald-100">
                {session.matchResult.privateKeyHex}
              </dd>
            </div>
            <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
              <dt className="w-32 shrink-0 font-medium text-emerald-900 dark:text-emerald-300">WIF (Compressed)</dt>
              <dd className="break-all font-mono text-emerald-950 select-all dark:text-emerald-100">
                {session.matchResult.wifCompressed}
              </dd>
            </div>
          </dl>
        </section>
      )}

      {/* Target & Telemetry 2-Column Split */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
        <section
          aria-labelledby="configured-target-heading"
          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div>
            <h2
              id="configured-target-heading"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Configured Target
            </h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Operation Label</dt>
                <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                  {form.label || 'Custom Verification'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Target P2PKH Address</dt>
                <dd className="mt-0.5 break-all font-mono text-xs text-slate-800 dark:text-slate-200">
                  {form.address || 'Not selected — choose from Library or Verify'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Key Range (Hex)</dt>
                <dd className="mt-0.5 break-all font-mono text-xs text-slate-800 dark:text-slate-200">
                  {form.startHex && form.endHex ? `${form.startHex} .. ${form.endHex}` : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Execution Profile</dt>
                <dd className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">
                  {form.strategy === 'ZERO_OVERLAP'
                    ? 'Zero-Overlap'
                    : form.strategy === 'RANDOM'
                      ? 'Random'
                      : 'Linear'}{' '}
                  · {form.mode === 'NORMAL' ? 'Normal' : form.mode === 'TURBO' ? 'Turbo' : 'Ultra'} ·{' '}
                  {form.workerCount} Web Worker{form.workerCount === 1 ? '' : 's'}
                  {form.useWebGpu && session.telemetry.webGpuSupported ? ' + WebGPU' : ''}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            {isRunning ? (
              <button
                type="button"
                onClick={onStopScan}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 whitespace-nowrap"
              >
                <Square className="h-4 w-4" aria-hidden="true" />
                <span>Stop Verification</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartScan}
                disabled={!form.validation.isValid}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 whitespace-nowrap dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>Start Verification</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenConfigure}
              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span>Configure</span>
            </button>
          </div>
        </section>

        <section
          aria-labelledby="telemetry-heading"
          className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div>
            <h2
              id="telemetry-heading"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Worker & Hardware Telemetry
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Live browser compute capacity detected locally without external telemetry.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex items-start gap-3">
                <Cpu className="mt-0.5 h-5 w-5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <div>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">Logical CPU Cores</span>
                  <span className="mt-0.5 block font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {session.telemetry.cpuCores} available threads
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <HardDrive className="mt-0.5 h-5 w-5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <div>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">Power, Memory &amp; GPU</span>
                  <span className="mt-0.5 block font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {session.telemetry.batteryPercent !== null
                      ? `${session.telemetry.batteryPercent}%${session.telemetry.isCharging ? ' · Charging' : ''}`
                      : session.telemetry.deviceMemoryGb !== null
                        ? `${session.telemetry.deviceMemoryGb} GB RAM`
                        : 'Browser Managed'}
                    {session.telemetry.webGpuSupported
                      ? ` · WebGPU (${session.telemetry.webGpuAdapter || 'Ready'})`
                      : ''}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 border-t border-slate-200 pt-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
            Engine uses <span className="font-mono">Montgomery Batch Affine</span> secp256k1 stepping (1 modular inverse per 1024 keys), <span className="font-mono">Feistel Zero-Overlap</span> permutation, and zero-allocation <span className="font-mono">RIPEMD160(SHA256(pub))</span> comparison ({strategyDisplayName}).
          </div>
        </section>
      </div>
    </div>
  );
}
