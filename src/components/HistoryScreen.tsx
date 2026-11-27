import { SlidersHorizontal, Trash2 } from 'lucide-react';
import type { ScanHistoryEntry } from '../domain/models';

interface HistoryScreenProps {
  entries: ScanHistoryEntry[];
  onClearHistory: () => void;
  onOpenConfigure: () => void;
}

export function HistoryScreen({
  entries,
  onClearHistory,
  onOpenConfigure,
}: HistoryScreenProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Operation History ({entries.length})
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Audit log of local verification runs. Private keys and WIF secrets are never persisted.
          </p>
        </div>

        {entries.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-slate-800"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Clear History</span>
          </button>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            No verification runs recorded yet.
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Completed, matched, and stopped verification runs will appear here without exposing key secrets.
          </p>
          <button
            type="button"
            onClick={onOpenConfigure}
            className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-amber-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-amber-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>Configure Verification</span>
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th scope="col" className="px-4 py-3">Timestamp</th>
                <th scope="col" className="px-4 py-3">Operation</th>
                <th scope="col" className="px-4 py-3">Outcome</th>
                <th scope="col" className="px-4 py-3">Target & Range</th>
                <th scope="col" className="px-4 py-3 text-right">Checked</th>
                <th scope="col" className="px-4 py-3 text-right">Duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {entries.map((entry) => {
                const formatted = new Date(entry.timestampMillis).toLocaleString();
                const outcomeText = entry.outcome.replace(/_/g, ' ');
                const outcomeTone =
                  entry.outcome === 'MATCH_FOUND'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : entry.outcome === 'ERROR'
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-slate-700 dark:text-slate-300';

                return (
                  <tr key={entry.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap dark:text-slate-400">
                      {formatted}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{entry.label}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {entry.strategyName ? `${entry.strategyName} · ` : ''}
                        {entry.modeName} · {entry.workerCount}w · {entry.note}
                      </div>
                    </td>
                    <td className={`px-4 py-3 text-xs font-semibold whitespace-nowrap ${outcomeTone}`}>
                      {outcomeText}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                      <div>{entry.targetAddress}</div>
                      <div className="text-slate-500 dark:text-slate-400">
                        {entry.startHex} .. {entry.endHex}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-900 tabular-nums whitespace-nowrap dark:text-slate-100">
                      {entry.keysChecked.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap dark:text-slate-300">
                      {(entry.durationMillis / 1000).toFixed(2)} s
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
