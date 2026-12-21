import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, Printer } from 'lucide-react';
import type { DomainResult, ReportMetadata } from '../types/domain';
import {
  formatIsoDate,
  formatIsoDateTimeUtc,
  getStatusLabel,
} from '../utils/lookupEngine';
import {
  computeReportSha256,
  exportResultsAsCsv,
  exportResultsAsJson,
} from '../utils/export';
import { TekzilverMark, ZetaLogo } from './ZetaLogo';

interface ReportViewProps {
  results: DomainResult[];
  meta: ReportMetadata;
  onChangeMeta: (next: ReportMetadata) => void;
  onGoToLookup: () => void;
}

export const ReportView: React.FC<ReportViewProps> = ({
  results,
  meta,
  onChangeMeta,
  onGoToLookup,
}) => {
  const [sha256, setSha256] = useState<string>('Calculating…');
  const [generatedAt] = useState<string>(() => new Date().toISOString());
  const [copiedHash, setCopiedHash] = useState(false);

  const summary = useMemo(() => {
    let resolved = 0;
    let partial = 0;
    let unavailable = 0;
    for (const r of results) {
      if (r.status === 'resolved') resolved++;
      else if (r.status === 'partial') partial++;
      else unavailable++;
    }
    return { total: results.length, resolved, partial, unavailable };
  }, [results]);

  useEffect(() => {
    if (results.length === 0) return;
    let active = true;
    void computeReportSha256(results, {
      title: meta.title,
      caseRef: meta.caseRef,
      analystName: meta.analystName,
      organization: meta.organization,
      classification: meta.classification,
    }).then((hash) => {
      if (active) setSha256(hash);
    });
    return () => {
      active = false;
    };
  }, [
    results,
    meta.title,
    meta.caseRef,
    meta.analystName,
    meta.organization,
    meta.classification,
  ]);

  const handleCopyHash = async () => {
    try {
      await navigator.clipboard.writeText(sha256);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 1600);
    } catch {
      // Clipboard blocked
    }
  };

  if (results.length === 0) {
    return (
      <section className="max-w-3xl mx-auto py-16 text-center animate-panel-settle no-print">
        <div className="inline-flex mb-5 group">
          <ZetaLogo size={52} />
        </div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          No Data to Print
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Run a batch domain lookup first to generate a branded ZetaWHOIS forensic report powered by Tekzilver.
        </p>
        <button
          type="button"
          onClick={onGoToLookup}
          className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
        >
          Go to Lookup
        </button>
      </section>
    );
  }

  return (
    <section className="animate-panel-settle">
      {/* Report Builder Controls (hidden when printing) */}
      <div className="no-print mb-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 mb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
              Branded Report Builder
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              Customize report details below before printing or saving as PDF. All fields stay on your device.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => exportResultsAsCsv(results, meta.caseRef)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => exportResultsAsJson(results, meta, sha256)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              JSON + Hash
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="lg:col-span-2">
            <label htmlFor="rep-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Report Title
            </label>
            <input
              id="rep-title"
              type="text"
              value={meta.title}
              onChange={(e) => onChangeMeta({ ...meta, title: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>

          <div>
            <label htmlFor="rep-case" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Case / Ticket Reference
            </label>
            <input
              id="rep-case"
              type="text"
              placeholder="e.g. INV-2026-0412"
              value={meta.caseRef}
              onChange={(e) => onChangeMeta({ ...meta, caseRef: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>

          <div>
            <label htmlFor="rep-class" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Handling Notice
            </label>
            <select
              id="rep-class"
              value={meta.classification}
              onChange={(e) =>
                onChangeMeta({
                  ...meta,
                  classification: e.target.value as ReportMetadata['classification'],
                })
              }
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            >
              <option value="Internal Use">Internal Use</option>
              <option value="TLP:CLEAR">TLP:CLEAR</option>
              <option value="TLP:GREEN">TLP:GREEN</option>
              <option value="TLP:AMBER">TLP:AMBER</option>
              <option value="Law Enforcement Sensitive">Law Enforcement Sensitive</option>
            </select>
          </div>

          <div>
            <label htmlFor="rep-analyst" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Prepared By (Analyst / Officer)
            </label>
            <input
              id="rep-analyst"
              type="text"
              placeholder="Optional name or badge ID"
              value={meta.analystName}
              onChange={(e) => onChangeMeta({ ...meta, analystName: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>

          <div>
            <label htmlFor="rep-org" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Department / Organization
            </label>
            <input
              id="rep-org"
              type="text"
              placeholder="Optional unit or agency"
              value={meta.organization}
              onChange={(e) => onChangeMeta({ ...meta, organization: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>

          <div className="lg:col-span-2">
            <label htmlFor="rep-notes" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Scope / Investigative Notes
            </label>
            <input
              id="rep-notes"
              type="text"
              placeholder="Optional context printed in the report header"
              value={meta.notes}
              onChange={(e) => onChangeMeta({ ...meta, notes: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <div className="inline-flex items-center gap-0.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => onChangeMeta({ ...meta, layout: 'summary' })}
                className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  meta.layout === 'summary'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Summary Table
              </button>
              <button
                type="button"
                onClick={() => onChangeMeta({ ...meta, layout: 'dossier' })}
                className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  meta.layout === 'dossier'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Full Forensic Dossier
              </button>
            </div>

            {meta.layout === 'dossier' && (
              <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={meta.includeDnsRecords}
                  onChange={(e) =>
                    onChangeMeta({ ...meta, includeDnsRecords: e.target.checked })
                  }
                  className="w-4 h-4 rounded border-slate-300 text-blue-600"
                />
                Include Complete DNS Tables
              </label>
            )}

            <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={meta.includeIntegrityHash}
                onChange={(e) =>
                  onChangeMeta({ ...meta, includeIntegrityHash: e.target.checked })
                }
                className="w-4 h-4 rounded border-slate-300 text-blue-600"
              />
              Include SHA-256 Digest
            </label>
          </div>
          <span className="text-slate-500 dark:text-slate-400">
            Tip: Use Landscape orientation in Print dialog for wide summary tables
          </span>
        </div>
      </div>

      {/* Printable Report Sheet (always styled crisp light paper for WYSIWYG print parity) */}
      <article className="print-surface max-w-[1100px] mx-auto bg-white text-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-7 sm:p-10 shadow-xs">
        {/* Handling Classification Line */}
        <div className="flex items-center justify-between text-[11px] font-semibold tracking-wide text-slate-700 pb-3 border-b border-slate-900 mb-6">
          <span>{meta.classification}</span>
          <span className="font-mono font-normal text-slate-500">
            {formatIsoDateTimeUtc(generatedAt)}
          </span>
        </div>

        {/* Branded Report Header */}
        <header className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-6 pb-6 border-b border-slate-200">
          <div className="flex items-start gap-4">
            <ZetaLogo size={46} variant="print" />
            <div>
              <div className="text-xs font-semibold text-blue-700 print-accent tracking-wide">
                ZetaWHOIS Forensic Report
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 mt-0.5 leading-tight">
                {meta.title || 'Domain Intelligence & WHOIS Report'}
              </h2>
              {meta.organization && (
                <p className="text-sm text-slate-600 mt-1">{meta.organization}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs sm:text-right shrink-0">
            <div>
              <div className="text-slate-500">Case Reference</div>
              <div className="font-mono font-semibold text-slate-900">
                {meta.caseRef || 'Not specified'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Prepared By</div>
              <div className="font-medium text-slate-900">
                {meta.analystName || 'Unattributed'}
              </div>
            </div>
          </div>
        </header>

        {/* Scope Notes & Summary Counts */}
        <div className="py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-xs">
          <div className="space-y-1 max-w-2xl">
            <div className="text-slate-500 font-medium">Executive Summary</div>
            <p className="text-slate-800 leading-relaxed">
              {meta.notes.trim()
                ? meta.notes
                : `Automated collection of publicly available ICANN/IANA RDAP registration records, authoritative DNS zone records, and IP network attribution for ${summary.total} target domain${summary.total === 1 ? '' : 's'}.`}
            </p>
          </div>
          <div className="flex items-center gap-6 shrink-0 tabular-nums font-mono">
            <div>
              <div className="font-sans text-[11px] text-slate-500">Domains</div>
              <div className="text-lg font-bold text-slate-900">{summary.total}</div>
            </div>
            <div>
              <div className="font-sans text-[11px] text-slate-500">Resolved</div>
              <div className="text-lg font-bold text-emerald-700">{summary.resolved}</div>
            </div>
            <div>
              <div className="font-sans text-[11px] text-slate-500">Partial</div>
              <div className="text-lg font-bold text-amber-700">{summary.partial}</div>
            </div>
            <div>
              <div className="font-sans text-[11px] text-slate-500">Errors</div>
              <div className="text-lg font-bold text-red-700">{summary.unavailable}</div>
            </div>
          </div>
        </div>

        {/* Summary Table (Always included) */}
        <div className="mt-6">
          <h3 className="text-sm font-bold text-slate-900 mb-3">
            01. Consolidated Target Summary
          </h3>
          <div className="overflow-x-auto">
            <table className="print-table w-full text-left border-collapse text-[11.5px]">
              <thead>
                <tr className="border-y border-slate-300 bg-slate-50 text-slate-700 font-semibold">
                  <th className="py-2 pr-3 pl-2">#</th>
                  <th className="py-2 px-2">Target</th>
                  <th className="py-2 px-2">Registrar / Network</th>
                  <th className="py-2 px-2 whitespace-nowrap">Created</th>
                  <th className="py-2 px-2 whitespace-nowrap">Expires / Upd.</th>
                  <th className="py-2 px-2">IP / Range &amp; ASN</th>
                  <th className="py-2 px-2">NS / PTR</th>
                  <th className="py-2 px-2">Mail / Sec</th>
                  <th className="py-2 pl-2 pr-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 align-top">
                {results.map((r, i) => {
                  const isIp = r.targetType === 'ip';
                  const ns =
                    r.dnsRecords.NS.length > 0
                      ? r.dnsRecords.NS.map((x) => x.data)
                      : r.rdap?.nameservers ?? [];
                  const ptrs = (r.dnsRecords.PTR ?? []).map((x) => x.data);
                  const dnssec =
                    r.dnsRecords.DS.length > 0 || r.rdap?.dnssecSigned === true
                      ? 'Signed'
                      : r.rdap?.dnssecSigned === false
                        ? 'Unsigned'
                        : '—';

                  return (
                    <tr key={r.domain} className="print-avoid-break">
                      <td className="py-2 pr-3 pl-2 font-mono text-slate-500 tabular-nums">
                        {i + 1}
                      </td>
                      <td className="py-2 px-2 font-mono font-semibold text-slate-900 break-all">
                        <div>{r.domain}</div>
                        {isIp && (
                          <div className="font-sans text-[10px] font-normal text-slate-500">
                            {(r.ipKind ?? 'ipv4').toUpperCase()}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-2 text-slate-800">
                        {isIp ? (
                          <>
                            <div>{r.ipRdap?.name || r.reservedLabel || 'RDAP unavailable'}</div>
                            {r.ipRdap?.abuseEmail && (
                              <div className="text-[10.5px] text-slate-500 break-all">
                                {r.ipRdap.abuseEmail}
                              </div>
                            )}
                          </>
                        ) : (
                          <>
                            <div>{r.rdap?.registrarName ?? 'RDAP unavailable'}</div>
                            {r.rdap?.abuseEmail && (
                              <div className="text-[10.5px] text-slate-500 break-all">
                                {r.rdap.abuseEmail}
                              </div>
                            )}
                          </>
                        )}
                      </td>
                      <td className="py-2 px-2 font-mono tabular-nums whitespace-nowrap text-slate-800">
                        {formatIsoDate(isIp ? r.ipRdap?.created : r.rdap?.created)}
                      </td>
                      <td className="py-2 px-2 font-mono tabular-nums whitespace-nowrap text-slate-800">
                        {formatIsoDate(isIp ? r.ipRdap?.updated : r.rdap?.expires)}
                      </td>
                      <td className="py-2 px-2 font-mono text-slate-800">
                        <div>{isIp ? r.ipRdap?.cidr ?? '—' : r.dnsRecords.A[0]?.data ?? '—'}</div>
                        {r.ipInfo?.asn && (
                          <div className="font-sans text-[10.5px] text-slate-500">
                            {[r.ipInfo.asn, r.ipInfo.countryCode].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-2 font-mono text-[10.5px] text-slate-700 break-all">
                        {isIp
                          ? ptrs.length > 0
                            ? ptrs[0]
                            : '—'
                          : ns.length > 0
                            ? ns.slice(0, 3).join(', ')
                            : '—'}
                      </td>
                      <td className="py-2 px-2 text-[10.5px] text-slate-700 whitespace-nowrap">
                        {isIp ? (
                          <div>{r.ipRdap?.rir?.split(' ')[0] ?? r.ipInfo?.countryCode ?? '—'}</div>
                        ) : (
                          <>
                            <div>MX: {r.dnsRecords.MX.length} · DNSSEC: {dnssec}</div>
                            <div className="text-slate-500">
                              DMARC: {r.dmarcSummary ?? 'None'}
                            </div>
                          </>
                        )}
                      </td>
                      <td className="py-2 pl-2 pr-2 font-semibold whitespace-nowrap text-slate-800">
                        {getStatusLabel(r.status)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Full Forensic Dossier Sections (when dossier mode selected) */}
        {meta.layout === 'dossier' && (
          <div className="mt-8 print-page-break">
            <h3 className="text-sm font-bold text-slate-900 mb-4 pb-2 border-b border-slate-300">
              02. Individual Target Forensic Sheets
            </h3>
            <div className="space-y-7">
              {results.map((r, idx) => {
                const isIp = r.targetType === 'ip';
                const dnsEntries = (
                  ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT', 'DMARC', 'SOA', 'CAA', 'DS', 'PTR'] as const
                ).flatMap((type) =>
                  (r.dnsRecords[type] ?? []).map((rec) => ({ label: type, rec }))
                );

                return (
                  <div
                    key={`dossier-${r.domain}`}
                    className="print-avoid-break pb-6 border-b border-slate-200 last:border-b-0"
                  >
                    <div className="flex items-baseline justify-between gap-4 mb-3">
                      <h4 className="text-base font-bold font-mono text-slate-900">
                        {idx + 1}. {r.domain}{' '}
                        <span className="font-sans text-xs font-normal text-slate-500">
                          ({isIp ? `${(r.ipKind ?? 'ipv4').toUpperCase()} IP` : 'Domain'})
                        </span>
                      </h4>
                      <span className="text-xs font-semibold text-slate-700">
                        {getStatusLabel(r.status)} · {formatIsoDateTimeUtc(r.checkedAt)}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1 text-xs mb-4">
                      {isIp ? (
                        <>
                          <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                            <span className="text-slate-500">Network Name</span>
                            <span className="font-mono text-right text-slate-900">
                              {r.ipRdap?.name ?? r.reservedLabel ?? 'RDAP unavailable'}
                            </span>
                          </div>
                          <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                            <span className="text-slate-500">CIDR / Range</span>
                            <span className="font-mono text-right text-slate-900">
                              {r.ipRdap?.cidr ?? '—'}
                            </span>
                          </div>
                          <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                            <span className="text-slate-500">RIR / Handle</span>
                            <span className="font-mono text-right text-slate-900">
                              {[r.ipRdap?.rir, r.ipRdap?.handle].filter(Boolean).join(' · ') || '—'}
                            </span>
                          </div>
                          <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                            <span className="text-slate-500">Organization</span>
                            <span className="font-mono text-right text-slate-900">
                              {r.ipRdap?.orgName || r.ipInfo?.org || '—'}
                            </span>
                          </div>
                          <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                            <span className="text-slate-500">Abuse Contact</span>
                            <span className="font-mono text-right text-slate-900 break-all">
                              {[r.ipRdap?.abuseEmail, r.ipRdap?.abusePhone].filter(Boolean).join(' · ') || '—'}
                            </span>
                          </div>
                          <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                            <span className="text-slate-500">ASN / Location</span>
                            <span className="font-mono text-right text-slate-900">
                              {[r.ipInfo?.asn, r.ipInfo?.city, r.ipInfo?.country]
                                .filter(Boolean)
                                .join(' · ') || '—'}
                            </span>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                            <span className="text-slate-500">Registrar</span>
                            <span className="font-mono text-right text-slate-900">
                              {r.rdap?.registrarName ?? 'RDAP unavailable'}
                            </span>
                          </div>
                          <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                            <span className="text-slate-500">IANA ID / Handle</span>
                            <span className="font-mono text-right text-slate-900">
                              {[r.rdap?.registrarIanaId, r.rdap?.handle].filter(Boolean).join(' / ') || '—'}
                            </span>
                          </div>
                          <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                            <span className="text-slate-500">Created (UTC)</span>
                            <span className="font-mono text-right text-slate-900">
                              {formatIsoDateTimeUtc(r.rdap?.created)}
                            </span>
                          </div>
                          <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                            <span className="text-slate-500">Expires (UTC)</span>
                            <span className="font-mono text-right text-slate-900">
                              {formatIsoDateTimeUtc(r.rdap?.expires)}
                            </span>
                          </div>
                          <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                            <span className="text-slate-500">Abuse Contact</span>
                            <span className="font-mono text-right text-slate-900 break-all">
                              {[r.rdap?.abuseEmail, r.rdap?.abusePhone].filter(Boolean).join(' · ') || '—'}
                            </span>
                          </div>
                          <div className="flex justify-between gap-3 py-1 border-b border-slate-100">
                            <span className="text-slate-500">Network / ASN</span>
                            <span className="font-mono text-right text-slate-900">
                              {[r.ipInfo?.asn, r.ipInfo?.org || r.ipInfo?.isp, r.ipInfo?.country]
                                .filter(Boolean)
                                .join(' · ') || '—'}
                            </span>
                          </div>
                          {r.rdap?.statuses && r.rdap.statuses.length > 0 && (
                            <div className="sm:col-span-2 flex justify-between gap-3 py-1 border-b border-slate-100">
                              <span className="text-slate-500 shrink-0">EPP Statuses</span>
                              <span className="font-mono text-right text-slate-800 break-words">
                                {r.rdap.statuses.join(', ')}
                              </span>
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {meta.includeDnsRecords && dnsEntries.length > 0 && (
                      <table className="print-table w-full text-left border-collapse text-[10.5px] font-mono">
                        <thead>
                          <tr className="border-y border-slate-200 bg-slate-50 text-slate-600 font-sans font-semibold">
                            <th className="py-1.5 px-2 w-16">Type</th>
                            <th className="py-1.5 px-2 w-16">TTL</th>
                            <th className="py-1.5 px-2">Value</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {dnsEntries.map((entry, di) => (
                            <tr key={`${r.domain}-${entry.label}-${di}`}>
                              <td className="py-1 px-2 font-semibold text-blue-700 print-accent">
                                {entry.label}
                              </td>
                              <td className="py-1 px-2 text-slate-500 tabular-nums">
                                {entry.rec.ttl}s
                              </td>
                              <td className="py-1 px-2 text-slate-900 break-all">
                                {entry.rec.data}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Integrity Digest & Disclaimer Notice */}
        {meta.includeIntegrityHash && (
          <div className="mt-8 pt-4 border-t border-slate-200 print-avoid-break">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-slate-700">
                Report Integrity Digest (SHA-256)
              </span>
              <button
                type="button"
                onClick={() => void handleCopyHash()}
                className="no-print inline-flex items-center gap-1 text-blue-700 hover:underline font-medium cursor-pointer"
              >
                {copiedHash ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedHash ? 'Copied' : 'Copy Hash'}
              </button>
            </div>
            <p className="mt-1 font-mono text-[10.5px] text-slate-700 break-all select-all">
              {sha256}
            </p>
            <p className="mt-1.5 text-[10.5px] text-slate-500 leading-relaxed">
              Disclaimer: All data is retrieved from publicly available third-party RDAP, WHOIS, DNS, and IP databases. ZetaWHOIS and Tekzilver assume no responsibility for errors, omissions, or inaccuracies; verify critical records independently with authoritative registries.
            </p>
          </div>
        )}

        {/* Branded Print Footer: Powered by Tekzilver */}
        <footer className="mt-8 pt-4 border-t border-slate-900 flex flex-wrap items-center justify-between gap-4 text-[11px] text-slate-600 print-avoid-break">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-900">ZetaWHOIS</span>
            <span aria-hidden="true">·</span>
            <span>{meta.classification}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span>Powered by</span>
            <TekzilverMark compact />
          </div>
        </footer>
      </article>
    </section>
  );
};
