import React, { useMemo, useRef, useState } from 'react';
import {
  FileUp,
  Search,
  Square,
  Trash2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { LookupOptions, ParsedTarget } from '../types/domain';
import { MAX_BATCH_SIZE, SAMPLE_TARGETS, parseDomainInput } from '../utils/sanitizer';
import { ZetaLogo } from './ZetaLogo';

interface DomainInputPanelProps {
  rawInput: string;
  onChangeInput: (val: string) => void;
  options: LookupOptions;
  onChangeOptions: (next: LookupOptions) => void;
  onStartLookup: (targets: ParsedTarget[]) => void;
  onStopLookup: () => void;
  isScanning: boolean;
  progress: { completed: number; total: number; currentDomain?: string };
  hasResults: boolean;
  onViewResults: () => void;
  onOpenGuide: () => void;
}

export const DomainInputPanel: React.FC<DomainInputPanelProps> = ({
  rawInput,
  onChangeInput,
  options,
  onChangeOptions,
  onStartLookup,
  onStopLookup,
  isScanning,
  progress,
  hasResults,
  onViewResults,
  onOpenGuide,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showInvalidDetails, setShowInvalidDetails] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  const parsed = useMemo(() => parseDomainInput(rawInput), [rawInput]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isScanning || parsed.valid.length === 0) return;
    onStartLookup(parsed.valid);
  };

  const handleFile = async (file: File) => {
    setFileError(null);
    if (file.size > 2 * 1024 * 1024) {
      setFileError('File exceeds 2 MB limit. Use a plain text or CSV list.');
      return;
    }
    try {
      const text = await file.text();
      onChangeInput(rawInput.trim() ? `${rawInput.trim()}\n${text}` : text);
    } catch {
      setFileError('Unable to read the selected file.');
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const progressPct =
    progress.total > 0 ? Math.min(100, Math.round((progress.completed / progress.total) * 100)) : 0;

  const summaryParts: string[] = [];
  if (parsed.domainCount > 0) {
    summaryParts.push(`${parsed.domainCount} domain${parsed.domainCount === 1 ? '' : 's'}`);
  }
  if (parsed.ipCount > 0) {
    summaryParts.push(`${parsed.ipCount} IP${parsed.ipCount === 1 ? '' : 's'}`);
  }

  return (
    <section className="max-w-5xl mx-auto animate-panel-settle">
      {/* Intro Heading */}
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="hidden sm:block pt-0.5 group">
            <ZetaLogo size={50} scanning={isScanning} />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
              Batch Domain &amp; IP WHOIS Lookup
            </h1>
            <p className="mt-1.5 text-sm sm:text-[15px] text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
              Paste domains, IPv4/IPv6 addresses, URLs, email addresses, or defanged indicators to retrieve public RDAP ownership, DNS records, reverse DNS, and hosting network details directly from your browser.
            </p>
          </div>
        </div>
        {hasResults && !isScanning && (
          <button
            type="button"
            onClick={onViewResults}
            className="self-start sm:self-center px-4 py-2 text-sm font-medium text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-900/70 bg-blue-50/70 dark:bg-blue-950/40 rounded-lg hover:bg-blue-100/70 dark:hover:bg-blue-900/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            View Latest Results
          </button>
        )}
      </div>

      {/* Main Input Surface (single-level elevation) */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <label
            htmlFor="domain-batch-input"
            className="text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            Target Domains &amp; IP Addresses
          </label>
          <div className="flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => onChangeInput(SAMPLE_TARGETS.join('\n'))}
              disabled={isScanning}
              className="text-blue-700 dark:text-blue-400 font-medium hover:underline disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Load Sample List
            </button>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              |
            </span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isScanning}
              className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 font-medium disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileUp className="w-3.5 h-3.5" />
              Import .txt / .csv
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.csv,text/plain,text/csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
                e.target.value = '';
              }}
            />
            {rawInput && (
              <>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  |
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onChangeInput('');
                    setShowInvalidDetails(false);
                    setFileError(null);
                  }}
                  disabled={isScanning}
                  className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 font-medium disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </button>
              </>
            )}
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!isScanning) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`relative rounded-lg transition-colors ${
            isDragging
              ? 'ring-2 ring-blue-500 bg-blue-50/40 dark:bg-blue-950/20'
              : ''
          }`}
        >
          <textarea
            id="domain-batch-input"
            value={rawInput}
            onChange={(e) => onChangeInput(e.target.value)}
            disabled={isScanning}
            spellCheck={false}
            rows={8}
            placeholder={`Paste domains or IP addresses (IPv4 / IPv6) separated by new lines, commas, or spaces:\nicann.org\ncloudflare.com\n1.1.1.1\n8.8.8.8\nhxxps://example[.]com/login\ninvestigator@iana.org`}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-3 font-mono text-[13px] leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 dark:focus:border-blue-500 disabled:opacity-60 resize-y"
          />
          {isDragging && (
            <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-blue-50/85 dark:bg-slate-900/90 pointer-events-none">
              <span className="text-sm font-semibold text-blue-700 dark:text-blue-300">
                Drop .txt or .csv file to import domains &amp; IPs
              </span>
            </div>
          )}
        </div>

        {fileError && (
          <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-400">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            {fileError}
          </p>
        )}

        {/* Live unboxed parse summary */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
            <span className={parsed.valid.length > 0 ? 'font-semibold text-slate-900 dark:text-slate-100' : ''}>
              {parsed.valid.length === 0
                ? '0 valid targets'
                : `${summaryParts.join(' · ')} ready`}
            </span>
            {parsed.duplicates.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{parsed.duplicates.length} duplicate{parsed.duplicates.length === 1 ? '' : 's'} removed</span>
              </>
            )}
            {parsed.invalid.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setShowInvalidDetails((v) => !v)}
                  className="inline-flex items-center gap-0.5 text-amber-700 dark:text-amber-400 font-medium hover:underline cursor-pointer"
                >
                  {parsed.invalid.length} skipped
                  {showInvalidDetails ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </>
            )}
            {parsed.truncatedCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-700 dark:text-amber-400 font-medium">
                  Limited to {MAX_BATCH_SIZE} per batch ({parsed.truncatedCount} omitted)
                </span>
              </>
            )}
          </div>
          <span className="text-slate-500 dark:text-slate-400">
            Supports domains, IPv4/IPv6, URLs, emails &amp; defanged ([.])
          </span>
        </div>

        {showInvalidDetails && parsed.invalid.length > 0 && (
          <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 max-h-36 overflow-y-auto">
            <ul className="space-y-1 text-xs font-mono">
              {parsed.invalid.slice(0, 30).map((entry, idx) => (
                <li key={`${entry.raw}-${idx}`} className="flex items-center justify-between gap-4 text-slate-600 dark:text-slate-400">
                  <span className="truncate text-slate-800 dark:text-slate-200">{entry.raw}</span>
                  <span className="font-sans text-amber-700 dark:text-amber-400 shrink-0">{entry.reason}</span>
                </li>
              ))}
              {parsed.invalid.length > 30 && (
                <li className="font-sans text-slate-500">
                  ...and {parsed.invalid.length - 30} more skipped entries
                </li>
              )}
            </ul>
          </div>
        )}

        {/* Controls & Primary CTA Row */}
        <div className="mt-5 pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 text-xs text-slate-700 dark:text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={options.includeRdap}
                disabled={isScanning}
                onChange={(e) =>
                  onChangeOptions({ ...options, includeRdap: e.target.checked })
                }
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer"
              />
              <span>WHOIS / RDAP</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={options.includeSecurityRecords}
                disabled={isScanning}
                onChange={(e) =>
                  onChangeOptions({ ...options, includeSecurityRecords: e.target.checked })
                }
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer"
              />
              <span>DMARC, CAA &amp; DNSSEC</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={options.includeIpGeo}
                disabled={isScanning}
                onChange={(e) =>
                  onChangeOptions({ ...options, includeIpGeo: e.target.checked })
                }
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 cursor-pointer"
              />
              <span>IP ASN &amp; Geo</span>
            </label>

            <div className="inline-flex items-center gap-2">
              <label htmlFor="concurrency-select" className="text-slate-500 dark:text-slate-400">
                Speed:
              </label>
              <select
                id="concurrency-select"
                value={options.concurrency}
                disabled={isScanning}
                onChange={(e) =>
                  onChangeOptions({
                    ...options,
                    concurrency: Number(e.target.value) as 2 | 4 | 6,
                  })
                }
                className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
              >
                <option value={2}>Gentle (2 parallel)</option>
                <option value={4}>Standard (4 parallel)</option>
                <option value={6}>Fast (6 parallel)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {isScanning ? (
              <button
                type="button"
                onClick={onStopLookup}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop Lookup
              </button>
            ) : (
              <button
                type="submit"
                disabled={parsed.valid.length === 0}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-500 dark:disabled:text-slate-400 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                <Search className="w-4 h-4" />
                Lookup {parsed.valid.length > 0 ? `${parsed.valid.length} Target${parsed.valid.length === 1 ? '' : 's'}` : 'Targets'}
              </button>
            )}
          </div>
        </div>

        {isScanning && (
          <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-4 text-xs mb-2">
              <span className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <ZetaLogo size={18} scanning />
                <span className="truncate">
                  {progress.currentDomain
                    ? `Resolving ${progress.currentDomain}`
                    : 'Preparing queries'}
                </span>
              </span>
              <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400 shrink-0">
                {progress.completed} / {progress.total} ({progressPct}%)
              </span>
            </div>
            <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-200 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}
      </form>

      {/* Quiet hairline feature notes */}
      <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6 pt-6 border-t border-slate-200 dark:border-slate-800 text-sm">
        <div>
          <h2 className="font-semibold text-slate-900 dark:text-slate-100">
            Domains &amp; IP Addresses
          </h2>
          <p className="mt-1 text-slate-600 dark:text-slate-400 leading-relaxed text-[13px]">
            Mix domain names and IPv4/IPv6 addresses in a single batch. Queries ICANN RDAP, regional RIRs (ARIN, RIPE, APNIC, LACNIC, AFRINIC), DNS, and reverse PTR records.
          </p>
        </div>
        <div>
          <h2 className="font-semibold text-slate-900 dark:text-slate-100">
            Private &amp; Browser-Only
          </h2>
          <p className="mt-1 text-slate-600 dark:text-slate-400 leading-relaxed text-[13px]">
            Zero data collection, no accounts, and no backend logs. Every lookup goes straight from your device to public registries over encrypted HTTPS.
          </p>
        </div>
        <div>
          <h2 className="font-semibold text-slate-900 dark:text-slate-100">
            New to DNS &amp; Hosting?
          </h2>
          <p className="mt-1 text-slate-600 dark:text-slate-400 leading-relaxed text-[13px]">
            Open the{' '}
            <button
              type="button"
              onClick={onOpenGuide}
              className="text-blue-700 dark:text-blue-400 font-medium hover:underline cursor-pointer"
            >
              User Guide &amp; Glossary
            </button>{' '}
            for clear explanations of domains, A records, ASN, VPS, shared vs. dedicated hosting, and report workflows.
          </p>
        </div>
      </div>
    </section>
  );
};
