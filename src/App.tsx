import { useCallback, useEffect, useRef, useState } from 'react';
import { Moon, Printer, Sun } from 'lucide-react';
import type {
  ActiveView,
  BatchHistoryEntry,
  DomainResult,
  LookupOptions,
  ParsedTarget,
  ReportMetadata,
} from './types/domain';
import { lookupSingleTarget, runBatchLookup } from './utils/lookupEngine';
import { isValidIpv6 } from './utils/sanitizer';
import {
  DEFAULT_REPORT_META,
  appendSessionHistory,
  loadTheme,
  purgeSensitiveBrowserData,
  saveTheme,
} from './utils/storage';
import { TekzilverMark, ZetaLogo } from './components/ZetaLogo';
import { DomainInputPanel } from './components/DomainInputPanel';
import { ResultsTable } from './components/ResultsTable';
import { ReportView } from './components/ReportView';
import { HistoryView } from './components/HistoryView';
import { UserGuideView } from './components/UserGuideView';
import { DisclaimerView, PrivacyPolicyView } from './components/LegalPages';

function createQueuedResult(target: ParsedTarget): DomainResult {
  return {
    domain: target.domain,
    originalInput: target.original,
    targetType: target.targetType,
    ipKind:
      target.targetType === 'ip'
        ? isValidIpv6(target.domain)
          ? 'ipv6'
          : 'ipv4'
        : undefined,
    status: 'queued',
    dnsRecords: {
      A: [],
      AAAA: [],
      CNAME: [],
      MX: [],
      NS: [],
      TXT: [],
      SOA: [],
      CAA: [],
      DS: [],
      DMARC: [],
      PTR: [],
    },
    warnings: [],
  };
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('lookup');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadTheme());
  const [rawInput, setRawInput] = useState('');
  const [options, setOptions] = useState<LookupOptions>({
    concurrency: 4,
    includeIpGeo: true,
    includeSecurityRecords: true,
    includeRdap: true,
  });

  const [results, setResults] = useState<DomainResult[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [progress, setProgress] = useState<{
    completed: number;
    total: number;
    currentDomain?: string;
  }>({ completed: 0, total: 0 });

  // Strict privacy: history and report metadata exist in memory only (never saved to disk)
  const [history, setHistory] = useState<BatchHistoryEntry[]>([]);
  const [reportMeta, setReportMeta] = useState<ReportMetadata>(() => ({
    ...DEFAULT_REPORT_META,
  }));

  const abortRef = useRef<AbortController | null>(null);

  // Purge any legacy stored history, report metadata, or cache on startup & page exit
  useEffect(() => {
    purgeSensitiveBrowserData();
    const handlePageHide = () => {
      purgeSensitiveBrowserData();
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const navigate = (view: ActiveView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartLookup = useCallback(
    async (targets: ParsedTarget[]) => {
      if (targets.length === 0) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const initialResults = targets.map(createQueuedResult);
      const latestMap = new Map<string, DomainResult>(
        initialResults.map((r) => [r.domain, r])
      );

      setResults(initialResults);
      setIsScanning(true);
      setProgress({ completed: 0, total: targets.length, currentDomain: targets[0]?.domain });
      setActiveView('results');
      window.scrollTo({ top: 0, behavior: 'smooth' });

      await runBatchLookup(targets, options, {
        signal: controller.signal,
        onProgress: (updatedResult, completed, total) => {
          latestMap.set(updatedResult.domain, updatedResult);
          setResults(Array.from(latestMap.values()));
          setProgress({
            completed,
            total,
            currentDomain: completed < total ? updatedResult.domain : undefined,
          });
        },
      });

      const finalSnapshot = Array.from(latestMap.values()).filter(
        (r) => r.status !== 'queued' && r.status !== 'scanning'
      );

      if (finalSnapshot.length > 0 && !controller.signal.aborted) {
        const label =
          finalSnapshot.length === 1
            ? finalSnapshot[0]!.domain
            : `${finalSnapshot[0]!.domain}, ${finalSnapshot[1]!.domain}${
                finalSnapshot.length > 2 ? ` +${finalSnapshot.length - 2} more` : ''
              }`;
        const entry: BatchHistoryEntry = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          createdAt: new Date().toISOString(),
          label,
          domainCount: finalSnapshot.length,
          resolvedCount: finalSnapshot.filter((r) => r.status === 'resolved').length,
          errorCount: finalSnapshot.filter(
            (r) => r.status === 'error' || r.status === 'nxdomain'
          ).length,
          results: finalSnapshot,
        };
        setHistory((prev) => appendSessionHistory(prev, entry));
      }

      if (abortRef.current === controller) {
        abortRef.current = null;
        setIsScanning(false);
      }
    },
    [options]
  );

  const handleStopLookup = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsScanning(false);
    setResults((prev) =>
      prev.map((r) =>
        r.status === 'queued' || r.status === 'scanning'
          ? { ...r, status: 'error', errorMessage: 'Stopped by user' }
          : r
      )
    );
  }, []);

  const handleRerunTarget = useCallback(
    async (domain: string) => {
      const existing = results.find((r) => r.domain === domain);
      const target: ParsedTarget = {
        domain,
        original: existing?.originalInput ?? domain,
        targetType: existing?.targetType ?? 'domain',
      };
      setResults((prev) =>
        prev.map((r) => (r.domain === domain ? { ...r, status: 'scanning' } : r))
      );
      try {
        const refreshed = await lookupSingleTarget(target, options);
        setResults((prev) => prev.map((r) => (r.domain === domain ? refreshed : r)));
      } catch (err) {
        setResults((prev) =>
          prev.map((r) =>
            r.domain === domain
              ? {
                  ...r,
                  status: 'error',
                  errorMessage: err instanceof Error ? err.message : 'Refresh failed',
                }
              : r
          )
        );
      }
    },
    [options, results]
  );

  const handleLoadHistory = (entry: BatchHistoryEntry) => {
    setResults(entry.results);
    navigate('results');
  };

  const handleDeleteHistory = (id: string) => {
    setHistory((prev) => prev.filter((e) => e.id !== id));
  };

  const handleClearAllSessionData = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsScanning(false);
    setProgress({ completed: 0, total: 0 });
    setHistory([]);
    setResults([]);
    setRawInput('');
    setReportMeta({ ...DEFAULT_REPORT_META });
    purgeSensitiveBrowserData();
  }, []);

  const hasCustomizedReportMeta =
    reportMeta.title !== DEFAULT_REPORT_META.title ||
    reportMeta.caseRef !== '' ||
    reportMeta.analystName !== '' ||
    reportMeta.organization !== '' ||
    reportMeta.notes !== '' ||
    reportMeta.classification !== DEFAULT_REPORT_META.classification;

  const hasActiveSessionData =
    results.length > 0 || rawInput.trim().length > 0 || hasCustomizedReportMeta;

  const navItems: Array<{ id: ActiveView; label: string }> = [
    { id: 'lookup', label: 'Lookup' },
    { id: 'results', label: 'Results' },
    { id: 'report', label: 'Report' },
    { id: 'history', label: 'History' },
    { id: 'guide', label: 'User Guide' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="no-print sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand mark */}
          <button
            type="button"
            onClick={() => navigate('lookup')}
            className="group inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md"
          >
            <ZetaLogo size={34} scanning={isScanning} />
            <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Zeta<span className="text-blue-700 dark:text-blue-400">WHOIS</span>
            </span>
          </button>

          {/* Zone 2: Clean single-line text nav links (5 links) */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 cursor-pointer ${
                    active
                      ? 'border-blue-700 dark:border-blue-400 text-slate-900 dark:text-slate-50 font-semibold'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action button */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                if (results.length === 0) {
                  navigate('lookup');
                  return;
                }
                if (activeView === 'report') {
                  window.print();
                  return;
                }
                navigate('report');
                window.setTimeout(() => window.print(), 250);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Report
            </button>
          </div>
        </div>

        {/* Mobile compact nav row */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden flex items-center justify-around border-t border-slate-100 dark:border-slate-800 px-1 overflow-x-auto"
        >
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`py-2.5 px-2.5 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                  active
                    ? 'border-blue-700 dark:border-blue-400 text-slate-900 dark:text-slate-50 font-semibold'
                    : 'border-transparent text-slate-600 dark:text-slate-400'
                }`}
              >
                {item.id === 'guide' ? 'Guide' : item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-7 sm:py-9 print-surface">
        {activeView === 'lookup' && (
          <DomainInputPanel
            rawInput={rawInput}
            onChangeInput={setRawInput}
            options={options}
            onChangeOptions={setOptions}
            onStartLookup={(targets) => void handleStartLookup(targets)}
            onStopLookup={handleStopLookup}
            isScanning={isScanning}
            progress={progress}
            hasResults={results.length > 0}
            onViewResults={() => navigate('results')}
            onOpenGuide={() => navigate('guide')}
          />
        )}

        {activeView === 'results' && (
          <ResultsTable
            results={results}
            history={history}
            isScanning={isScanning}
            progress={progress}
            caseRef={reportMeta.caseRef}
            onRerunTarget={(target) => void handleRerunTarget(target)}
            onGoToLookup={() => navigate('lookup')}
          />
        )}

        {activeView === 'report' && (
          <ReportView
            results={results}
            meta={reportMeta}
            onChangeMeta={setReportMeta}
            onGoToLookup={() => navigate('lookup')}
          />
        )}

        {activeView === 'history' && (
          <HistoryView
            entries={history}
            hasActiveSessionData={hasActiveSessionData}
            onLoadEntry={handleLoadHistory}
            onDeleteEntry={handleDeleteHistory}
            onClearAll={handleClearAllSessionData}
            onGoToLookup={() => navigate('lookup')}
          />
        )}

        {activeView === 'guide' && <UserGuideView />}

        {activeView === 'privacy' && <PrivacyPolicyView />}

        {activeView === 'disclaimer' && <DisclaimerView />}
      </main>

      {/* Persistent Footer — Branded "Powered by Tekzilver" */}
      <footer className="no-print border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2.5 gap-y-1">
            <span className="font-semibold text-slate-900 dark:text-slate-100">ZetaWHOIS</span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              Powered by
              <TekzilverMark />
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
            <span className="text-slate-500 dark:text-slate-400">MIT License</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <button
              type="button"
              onClick={() => navigate('guide')}
              className={`hover:text-slate-900 dark:hover:text-slate-100 hover:underline whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'guide' ? 'text-slate-900 dark:text-slate-100 font-semibold' : ''
              }`}
            >
              User Guide
            </button>
            <button
              type="button"
              onClick={() => navigate('privacy')}
              className={`hover:text-slate-900 dark:hover:text-slate-100 hover:underline whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'privacy' ? 'text-slate-900 dark:text-slate-100 font-semibold' : ''
              }`}
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => navigate('disclaimer')}
              className={`hover:text-slate-900 dark:hover:text-slate-100 hover:underline whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'disclaimer' ? 'text-slate-900 dark:text-slate-100 font-semibold' : ''
              }`}
            >
              Disclaimer
            </button>
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {theme === 'light' ? (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  Dark Mode
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  Light Mode
                </>
              )}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
