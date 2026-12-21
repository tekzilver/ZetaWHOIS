import React from 'react';
import { ArrowUpRight, Download, Trash2 } from 'lucide-react';
import type { BatchHistoryEntry } from '../types/domain';
import { formatIsoDateTimeUtc } from '../utils/lookupEngine';
import { exportResultsAsCsv } from '../utils/export';
import { ZetaLogo } from './ZetaLogo';

interface HistoryViewProps {
  entries: BatchHistoryEntry[];
  hasActiveSessionData: boolean;
  onLoadEntry: (entry: BatchHistoryEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
  onGoToLookup: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  entries,
  hasActiveSessionData,
  onLoadEntry,
  onDeleteEntry,
  onClearAll,
  onGoToLookup,
}) => {
  if (entries.length === 0) {
    return (
      <section className="max-w-3xl mx-auto py-16 text-center animate-panel-settle">
        <div className="inline-flex mb-5 group">
          <ZetaLogo size={52} />
        </div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          No Session History
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
          For strict privacy, ZetaWHOIS never saves your searches, results, or reports to browser storage or any server. Session history exists in memory only while this tab is open and is permanently erased when you refresh or close the browser.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {hasActiveSessionData && (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Clear All Session Data
            </button>
          )}
          <button
            type="button"
            onClick={onGoToLookup}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
          >
            Run a Lookup
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-5xl mx-auto animate-panel-settle">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Session Lookup History
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Kept in memory for this tab only — closing or refreshing the browser permanently erases everything.
          </p>
        </div>
        <button
          type="button"
          onClick={onClearAll}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear All History &amp; Results
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
        {entries.map((entry) => (
          <div
            key={entry.id}
            className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
          >
            <div className="min-w-0">
              <div className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {entry.label}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span>{formatIsoDateTimeUtc(entry.createdAt)}</span>
                <span aria-hidden="true">·</span>
                <span>{entry.domainCount} target{entry.domainCount === 1 ? '' : 's'}</span>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                  {entry.resolvedCount} resolved
                </span>
                {entry.errorCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-red-700 dark:text-red-400 font-medium">
                      {entry.errorCount} errors
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onLoadEntry(entry)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-900/70 bg-blue-50/60 dark:bg-blue-950/30 rounded-lg hover:bg-blue-100/60 dark:hover:bg-blue-900/50 transition-colors cursor-pointer"
              >
                Open
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => exportResultsAsCsv(entry.results)}
                title="Export batch as CSV"
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteEntry(entry.id)}
                title="Delete batch"
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
