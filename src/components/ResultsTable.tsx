import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Download,
  ExternalLink,
  History,
  Printer,
  RotateCw,
  Search,
} from 'lucide-react';
import type {
  BatchHistoryEntry,
  DnsRecord,
  DomainResult,
  DomainStatus,
} from '../types/domain';
import {
  daysUntilDate,
  describeEppStatus,
  formatIsoDate,
  formatIsoDateTimeUtc,
  getStatusLabel,
} from '../utils/lookupEngine';
import {
  exportResultsAsCsv,
  exportResultsAsJson,
  formatDomainSummaryText,
} from '../utils/export';
import {
  extractSoaEmail,
  getDomainHistoryLinks,
  getDomainReversePivots,
  getIpReversePivots,
  getSafeExternalIpLinks,
  getSafeExternalLinks,
} from '../utils/sanitizer';
import { ZetaLogo } from './ZetaLogo';

interface ResultsTableProps {
  results: DomainResult[];
  history: BatchHistoryEntry[];
  isScanning: boolean;
  progress: { completed: number; total: number };
  caseRef?: string;
  onRerunTarget: (target: string) => void;
  onOpenReport: () => void;
  onGoToLookup: () => void;
}

type FilterMode = 'all' | 'domains' | 'ips' | 'resolved' | 'errors';
type SortField = 'domain' | 'created' | 'expires' | 'status';

function statusColorClass(status: DomainStatus): string {
  switch (status) {
    case 'resolved':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'partial':
      return 'text-amber-700 dark:text-amber-400';
    case 'nxdomain':
    case 'error':
      return 'text-red-700 dark:text-red-400';
    case 'scanning':
      return 'text-blue-700 dark:text-blue-400';
    default:
      return 'text-slate-500 dark:text-slate-400';
  }
}

interface LocalSnapshot {
  checkedAt: string;
  ip?: string;
  registrarOrNet?: string;
}

export const ResultsTable: React.FC<ResultsTableProps> = ({
  results,
  history,
  isScanning,
  progress,
  caseRef,
  onRerunTarget,
  onOpenReport,
  onGoToLookup,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [sortField, setSortField] = useState<SortField>('domain');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [rawOpen, setRawOpen] = useState<Set<string>>(() => new Set());
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const counts = useMemo(() => {
    let resolved = 0;
    let errors = 0;
    let domains = 0;
    let ips = 0;
    for (const r of results) {
      if (r.targetType === 'ip') ips++;
      else domains++;
      if (r.status === 'resolved') resolved++;
      else if (r.status === 'error' || r.status === 'nxdomain') errors++;
    }
    return { all: results.length, domains, ips, resolved, errors };
  }, [results]);

  // Build map of earlier local snapshots from browser history for real change detection
  const localSnapshots = useMemo(() => {
    const map = new Map<string, LocalSnapshot[]>();
    for (const batch of history) {
      for (const item of batch.results) {
        const list = map.get(item.domain) ?? [];
        list.push({
          checkedAt: item.checkedAt ?? batch.createdAt,
          ip: item.targetType === 'ip' ? item.domain : item.dnsRecords.A[0]?.data,
          registrarOrNet:
            item.targetType === 'ip'
              ? item.ipRdap?.name || item.ipInfo?.org
              : item.rdap?.registrarName,
        });
        map.set(item.domain, list);
      }
    }
    return map;
  }, [history]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = results.filter((r) => {
      if (filterMode === 'domains' && r.targetType === 'ip') return false;
      if (filterMode === 'ips' && r.targetType !== 'ip') return false;
      if (filterMode === 'resolved' && r.status !== 'resolved') return false;
      if (filterMode === 'errors' && r.status !== 'error' && r.status !== 'nxdomain') return false;
      if (!q) return true;

      const haystack = [
        r.domain,
        r.rdap?.registrarName,
        r.rdap?.abuseEmail,
        r.rdap?.registrantOrg,
        r.ipRdap?.name,
        r.ipRdap?.handle,
        r.ipRdap?.cidr,
        r.ipRdap?.rir,
        r.ipRdap?.orgName,
        r.ipRdap?.abuseEmail,
        r.reservedLabel,
        r.ipInfo?.asn,
        r.ipInfo?.org,
        r.ipInfo?.isp,
        r.ipInfo?.country,
        ...(r.dnsRecords.PTR ?? []).map((x) => x.data),
        ...r.dnsRecords.A.map((x) => x.data),
        ...r.dnsRecords.AAAA.map((x) => x.data),
        ...r.dnsRecords.NS.map((x) => x.data),
        ...r.dnsRecords.MX.map((x) => x.data),
        ...(r.rdap?.nameservers ?? []),
        getStatusLabel(r.status),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'domain') {
        cmp = a.domain.localeCompare(b.domain);
      } else if (sortField === 'created') {
        const ac = a.targetType === 'ip' ? a.ipRdap?.created : a.rdap?.created;
        const bc = b.targetType === 'ip' ? b.ipRdap?.created : b.rdap?.created;
        cmp = (ac ?? '9999').localeCompare(bc ?? '9999');
      } else if (sortField === 'expires') {
        cmp = (a.rdap?.expires ?? '9999').localeCompare(b.rdap?.expires ?? '9999');
      } else if (sortField === 'status') {
        cmp = a.status.localeCompare(b.status);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [results, searchQuery, filterMode, sortField, sortDir]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const toggleExpand = (domain: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(domain)) next.delete(domain);
      else next.add(domain);
      return next;
    });
  };

  const toggleRaw = (domain: string) => {
    setRawOpen((prev) => {
      const next = new Set(prev);
      if (next.has(domain)) next.delete(domain);
      else next.add(domain);
      return next;
    });
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600);
    } catch {
      // Clipboard API may be blocked
    }
  };

  if (results.length === 0) {
    return (
      <section className="max-w-3xl mx-auto py-16 text-center animate-panel-settle">
        <div className="inline-flex mb-5 group">
          <ZetaLogo size={54} />
        </div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          No Lookup Results Yet
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Paste a batch of domain names or IP addresses in the Lookup tab to inspect WHOIS/RDAP ownership, DNS records, and hosting infrastructure in neat rows.
        </p>
        <button
          type="button"
          onClick={onGoToLookup}
          className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
        >
          Start a Lookup
        </button>
      </section>
    );
  }

  const allExpanded = filtered.length > 0 && filtered.every((r) => expanded.has(r.domain));

  return (
    <section className="animate-panel-settle">
      {/* Header Summary Strip */}
      <div className="mb-5 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            {isScanning && <ZetaLogo size={24} scanning />}
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              WHOIS &amp; DNS Results
            </h1>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            <span>{counts.all} total</span>
            {counts.domains > 0 && counts.ips > 0 && (
              <>
                <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-700">·</span>
                <span>{counts.domains} domains, {counts.ips} IPs</span>
              </>
            )}
            <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-700">·</span>
            <span className="text-emerald-700 dark:text-emerald-400 font-medium">{counts.resolved} resolved</span>
            {counts.errors > 0 && (
              <>
                <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-700">·</span>
                <span className="text-red-700 dark:text-red-400 font-medium">{counts.errors} unavailable / error</span>
              </>
            )}
            {isScanning && (
              <>
                <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-700">·</span>
                <span className="text-blue-700 dark:text-blue-400 font-medium">
                  Scanning {progress.completed}/{progress.total}
                </span>
              </>
            )}
          </p>
        </div>

        {/* Export & Print Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportResultsAsCsv(filtered, caseRef)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => exportResultsAsJson(filtered, caseRef ? { caseRef } : undefined)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            JSON
          </button>
          <button
            type="button"
            onClick={onOpenReport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Report
          </button>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="mb-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by domain, IP, registrar, ASN, NS..."
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
            />
          </div>

          <div
            role="tablist"
            aria-label="Filter results"
            className="inline-flex items-center gap-0.5 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg overflow-x-auto"
          >
            {(
              [
                { id: 'all', label: `All (${counts.all})` },
                ...(counts.ips > 0
                  ? [
                      { id: 'domains' as FilterMode, label: `Domains (${counts.domains})` },
                      { id: 'ips' as FilterMode, label: `IPs (${counts.ips})` },
                    ]
                  : []),
                { id: 'resolved', label: `Resolved (${counts.resolved})` },
                { id: 'errors', label: `Errors (${counts.errors})` },
              ] as Array<{ id: FilterMode; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filterMode === tab.id}
                onClick={() => setFilterMode(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                  filterMode === tab.id
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (allExpanded) setExpanded(new Set());
            else setExpanded(new Set(filtered.map((r) => r.domain)));
          }}
          className="self-start lg:self-auto text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {allExpanded ? 'Collapse All Rows' : 'Expand All Rows'}
        </button>
      </div>

      {/* Main High-Density Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                <th className="w-9 py-3 pl-3 pr-1" aria-label="Expand details" />
                <th className="py-3 px-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('domain')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    Target
                    <ArrowUpDown className="w-3 h-3 opacity-60" />
                  </button>
                </th>
                <th className="py-3 px-3 whitespace-nowrap">Registrar / Network</th>
                <th className="py-3 px-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('created')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    Dates
                    <ArrowUpDown className="w-3 h-3 opacity-60" />
                  </button>
                </th>
                <th className="py-3 px-3 whitespace-nowrap">IP / Range &amp; ASN</th>
                <th className="py-3 px-3 whitespace-nowrap">NS / Reverse DNS</th>
                <th className="py-3 px-3 whitespace-nowrap">Mail &amp; Security</th>
                <th className="py-3 px-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort('status')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                  >
                    Status
                    <ArrowUpDown className="w-3 h-3 opacity-60" />
                  </button>
                </th>
                <th className="py-3 pl-2 pr-4 text-right whitespace-nowrap">Copy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    No targets match your current filter.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => {
                  const isOpen = expanded.has(row.domain);
                  const isIp = row.targetType === 'ip';
                  const nsList =
                    row.dnsRecords.NS.length > 0
                      ? row.dnsRecords.NS.map((n) => n.data)
                      : row.rdap?.nameservers ?? [];
                  const ptrList = (row.dnsRecords.PTR ?? []).map((p) => p.data);
                  const primaryIp = row.dnsRecords.A[0]?.data;
                  const expDays = isIp ? null : daysUntilDate(row.rdap?.expires);
                  const expiringSoon = expDays !== null && expDays <= 60;
                  const dnssecSigned =
                    row.dnsRecords.DS.length > 0 || row.rdap?.dnssecSigned === true;
                  const dnssecLabel = dnssecSigned
                    ? 'DNSSEC'
                    : row.rdap?.dnssecSigned === false
                      ? 'No DNSSEC'
                      : 'DNSSEC?';

                  return (
                    <React.Fragment key={row.domain}>
                      <tr
                        onClick={() => toggleExpand(row.domain)}
                        className={`align-top cursor-pointer transition-colors ${
                          isOpen
                            ? 'bg-blue-50/40 dark:bg-blue-950/20'
                            : 'hover:bg-slate-50/90 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-3.5 pl-3 pr-1 text-slate-400">
                          {isOpen ? (
                            <ChevronDown className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </td>

                        {/* Target */}
                        <td className="py-3.5 px-3">
                          <div className="font-mono font-semibold text-slate-900 dark:text-slate-50 whitespace-nowrap">
                            {row.domain}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {isIp
                              ? `${(row.ipKind ?? 'ipv4').toUpperCase()} Address${row.ipRdap?.country ? ` · ${row.ipRdap.country}` : ''}`
                              : [
                                  row.rdap?.unicodeName &&
                                  row.rdap.unicodeName.toLowerCase() !== row.domain
                                    ? row.rdap.unicodeName
                                    : null,
                                  row.rdap?.registrantCountry
                                    ? `Reg. ${row.rdap.registrantCountry}`
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ') || 'Domain'}
                          </div>
                        </td>

                        {/* Registrar / Network */}
                        <td className="py-3.5 px-3 max-w-[220px]">
                          {isIp ? (
                            row.reservedLabel ? (
                              <div className="text-slate-800 dark:text-slate-200 text-xs">
                                {row.reservedLabel}
                              </div>
                            ) : row.ipRdap?.name || row.ipRdap?.orgName ? (
                              <>
                                <div className="text-slate-900 dark:text-slate-100 truncate">
                                  {row.ipRdap.name || row.ipRdap.orgName}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                  {row.ipRdap.rir || row.ipRdap.abuseEmail || row.ipRdap.handle || ''}
                                </div>
                              </>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500 text-xs">
                                {row.status === 'scanning' ? 'Querying…' : 'RDAP unavailable'}
                              </span>
                            )
                          ) : row.rdap?.registrarName ? (
                            <>
                              <div className="text-slate-900 dark:text-slate-100 truncate" title={row.rdap.registrarName}>
                                {row.rdap.registrarName}
                              </div>
                              {row.rdap.abuseEmail && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5" title={row.rdap.abuseEmail}>
                                  {row.rdap.abuseEmail}
                                </div>
                              )}
                            </>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500 text-xs">
                              {row.status === 'scanning' ? 'Querying…' : 'RDAP unavailable'}
                            </span>
                          )}
                        </td>

                        {/* Dates */}
                        <td className="py-3.5 px-3 font-mono text-xs tabular-nums whitespace-nowrap">
                          <div className="text-slate-800 dark:text-slate-200">
                            {formatIsoDate(isIp ? row.ipRdap?.created : row.rdap?.created)}
                          </div>
                          {isIp ? (
                            <div className="mt-0.5 text-slate-500 dark:text-slate-400">
                              Upd. {formatIsoDate(row.ipRdap?.updated)}
                            </div>
                          ) : (
                            <div
                              className={`mt-0.5 ${
                                expiringSoon
                                  ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {formatIsoDate(row.rdap?.expires)}
                              {expiringSoon && expDays !== null && (
                                <span className="ml-1 font-sans text-[11px]">
                                  ({expDays < 0 ? 'expired' : `${expDays}d`})
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        {/* IP / Range & ASN */}
                        <td className="py-3.5 px-3 max-w-[220px]">
                          {isIp ? (
                            <>
                              <div className="font-mono text-xs text-slate-900 dark:text-slate-100 tabular-nums truncate">
                                {row.ipRdap?.cidr ?? (row.reservedLabel ? 'Non-routable' : '—')}
                              </div>
                              {(row.ipInfo?.asn || row.ipInfo?.org || row.ipInfo?.countryCode) && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                  {[row.ipInfo.asn, row.ipInfo.countryCode, row.ipInfo.org || row.ipInfo.isp]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </div>
                              )}
                            </>
                          ) : primaryIp ? (
                            <>
                              <div className="font-mono text-xs text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                                {primaryIp}
                                {row.dnsRecords.A.length > 1 && (
                                  <span className="text-slate-400 ml-1">
                                    +{row.dnsRecords.A.length - 1}
                                  </span>
                                )}
                              </div>
                              {(row.ipInfo?.asn || row.ipInfo?.org || row.ipInfo?.countryCode) && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                  {[row.ipInfo.asn, row.ipInfo.countryCode, row.ipInfo.org || row.ipInfo.isp]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </div>
                              )}
                            </>
                          ) : row.dnsRecords.CNAME[0] ? (
                            <div className="font-mono text-xs text-slate-700 dark:text-slate-300 truncate">
                              CNAME {row.dnsRecords.CNAME[0].data}
                            </div>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500 text-xs">No A record</span>
                          )}
                        </td>

                        {/* NS / Reverse DNS */}
                        <td className="py-3.5 px-3 max-w-[200px]">
                          {isIp ? (
                            ptrList.length > 0 ? (
                              <div className="font-mono text-[11.5px] text-slate-700 dark:text-slate-300 truncate" title={ptrList[0]}>
                                {ptrList[0]}
                              </div>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500 text-xs">No PTR</span>
                            )
                          ) : nsList.length > 0 ? (
                            <div className="font-mono text-[11.5px] text-slate-700 dark:text-slate-300 space-y-0.5">
                              <div className="truncate" title={nsList[0]}>
                                {nsList[0]}
                              </div>
                              {nsList.length > 1 && (
                                <div className="text-slate-500 dark:text-slate-400 truncate font-sans text-[11px]">
                                  +{nsList.length - 1} more NS
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500 text-xs">—</span>
                          )}
                        </td>

                        {/* Mail & Security */}
                        <td className="py-3.5 px-3 whitespace-nowrap text-xs">
                          {isIp ? (
                            <div className="text-slate-600 dark:text-slate-400">
                              <div>{row.ipRdap?.abuseEmail ? 'Abuse listed' : 'No abuse email'}</div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {row.ipInfo?.city || row.ipInfo?.country || '—'}
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="text-slate-800 dark:text-slate-200 tabular-nums">
                                {row.dnsRecords.MX.length > 0
                                  ? `${row.dnsRecords.MX.length} MX`
                                  : 'No MX'}
                                <span aria-hidden="true" className="mx-1.5 text-slate-300 dark:text-slate-700">·</span>
                                <span className={dnssecSigned ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-slate-500 dark:text-slate-400'}>
                                  {dnssecLabel}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                SPF {row.spfSummary ? 'yes' : 'no'}
                                <span aria-hidden="true" className="mx-1.5 text-slate-300 dark:text-slate-700">·</span>
                                DMARC {row.dmarcSummary ?? 'no'}
                              </div>
                            </>
                          )}
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span className={`text-xs font-semibold ${statusColorClass(row.status)}`}>
                            {getStatusLabel(row.status)}
                          </span>
                          {typeof row.durationMs === 'number' && (
                            <div className="font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums mt-0.5">
                              {row.durationMs} ms
                            </div>
                          )}
                        </td>

                        {/* Copy Action */}
                        <td
                          className="py-3.5 pl-2 pr-4 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => void copyText(row.domain, formatDomainSummaryText(row))}
                            title="Copy summary"
                            className="inline-flex items-center justify-center w-8 h-8 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            {copiedKey === row.domain ? (
                              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                          </button>
                        </td>
                      </tr>

                      {/* Expanded Forensic Detail Sub-View */}
                      {isOpen && (
                        <tr className="bg-slate-50/70 dark:bg-slate-950/60">
                          <td colSpan={9} className="px-4 sm:px-6 py-5 border-t border-slate-200 dark:border-slate-800">
                            {isIp ? (
                              <ExpandedIpDetail
                                row={row}
                                rawVisible={rawOpen.has(row.domain)}
                                onToggleRaw={() => toggleRaw(row.domain)}
                                onCopy={(k, v) => void copyText(k, v)}
                                copiedKey={copiedKey}
                                onRerun={() => onRerunTarget(row.domain)}
                              />
                            ) : (
                              <ExpandedDomainDetail
                                row={row}
                                earlierSnapshots={(localSnapshots.get(row.domain) ?? []).filter(
                                  (s) => s.checkedAt !== row.checkedAt
                                )}
                                rawVisible={rawOpen.has(row.domain)}
                                onToggleRaw={() => toggleRaw(row.domain)}
                                onCopy={(k, v) => void copyText(k, v)}
                                copiedKey={copiedKey}
                                onRerun={() => onRerunTarget(row.domain)}
                              />
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};

interface ExpandedIpDetailProps {
  row: DomainResult;
  rawVisible: boolean;
  onToggleRaw: () => void;
  onCopy: (key: string, text: string) => void;
  copiedKey: string | null;
  onRerun: () => void;
}

const ExpandedIpDetail: React.FC<ExpandedIpDetailProps> = ({
  row,
  rawVisible,
  onToggleRaw,
  onCopy,
  copiedKey,
  onRerun,
}) => {
  const ipLinks = getSafeExternalIpLinks(row.domain);
  const ptrs = row.dnsRecords.PTR ?? [];

  return (
    <div className="space-y-6 animate-panel-settle">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
          IP WHOIS checked {formatIsoDateTimeUtc(row.checkedAt)}
          {row.ipRdap?.rir && (
            <>
              <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-700">·</span>
              <span>Registry: {row.ipRdap.rir}</span>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <button
            type="button"
            onClick={onRerun}
            className="inline-flex items-center gap-1 font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            Refresh IP
          </button>
          {row.ipRdap?.raw && (
            <button
              type="button"
              onClick={onToggleRaw}
              className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300 hover:underline cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5" />
              {rawVisible ? 'Hide Raw RDAP' : 'Raw RDAP JSON'}
            </button>
          )}
        </div>
      </div>

      {row.reservedLabel ? (
        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          This address falls inside a reserved / non-public range (<strong>{row.reservedLabel}</strong>). For privacy and accuracy, ZetaWHOIS does not query external registries for private or local IP addresses.
        </p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div>
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3">
              IP WHOIS / RIR Allocation
            </h3>
            {row.ipRdap ? (
              <dl className="divide-y divide-slate-200/80 dark:divide-slate-800/80 text-xs">
                {[
                  ['Network Name', row.ipRdap.name ?? '—'],
                  ['Net Range / CIDR', row.ipRdap.cidr ?? '—'],
                  ['Handle', row.ipRdap.handle ?? '—'],
                  ['Parent Handle', row.ipRdap.parentHandle ?? '—'],
                  ['Allocation Type', row.ipRdap.type ?? '—'],
                  ['Organization', row.ipRdap.orgName ?? '—'],
                  ['Country', row.ipRdap.country ?? '—'],
                  ['Abuse Contact', [row.ipRdap.abuseEmail, row.ipRdap.abusePhone].filter(Boolean).join(' · ') || '—'],
                  ['Registered (UTC)', formatIsoDateTimeUtc(row.ipRdap.created)],
                  ['Last Changed (UTC)', formatIsoDateTimeUtc(row.ipRdap.updated)],
                  ['Port 43 WHOIS', row.ipRdap.port43 ?? '—'],
                ].map(([label, value]) => (
                  <div key={label} className="py-1.5 flex items-start justify-between gap-4">
                    <dt className="text-slate-500 dark:text-slate-400 shrink-0">{label}</dt>
                    <dd className="font-mono text-slate-900 dark:text-slate-100 text-right break-all">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {row.rdapError ?? 'IP WHOIS/RDAP data was skipped or unavailable.'}
              </p>
            )}
          </div>

          <div className="space-y-5">
            <div>
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3">
                ASN, Geolocation &amp; Reverse DNS
              </h3>
              <dl className="divide-y divide-slate-200/80 dark:divide-slate-800/80 text-xs">
                {[
                  ['ASN', row.ipInfo?.asn ?? '—'],
                  ['ISP / Provider', row.ipInfo?.isp ?? '—'],
                  ['Org', row.ipInfo?.org ?? '—'],
                  [
                    'Location',
                    [row.ipInfo?.city, row.ipInfo?.region, row.ipInfo?.country]
                      .filter(Boolean)
                      .join(', ') || '—',
                  ],
                  ['Timezone', row.ipInfo?.timezone ?? '—'],
                  ['Reverse DNS (PTR)', ptrs.length > 0 ? ptrs.map((p) => p.data).join(', ') : 'None published'],
                ].map(([label, value]) => (
                  <div key={label} className="py-1.5 flex items-start justify-between gap-4">
                    <dt className="text-slate-500 dark:text-slate-400 shrink-0">{label}</dt>
                    <dd className="font-mono text-slate-900 dark:text-slate-100 text-right break-all">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            {ipLinks.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
                  External IP Investigation Links
                </h3>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                  {ipLinks.map((link) => (
                    <a
                      key={link.label}
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-blue-700 dark:text-blue-400 hover:underline"
                    >
                      {link.label}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {(() => {
              const ipPivots = getIpReversePivots({
                ip: row.domain,
                abuseEmail: row.ipRdap?.abuseEmail,
              });
              if (ipPivots.length === 0) return null;
              return (
                <div>
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
                    Reverse Lookup Pivots (Related Domains &amp; Hosts)
                  </h3>
                  <ul className="divide-y divide-slate-200/70 dark:divide-slate-800/70 text-xs">
                    {ipPivots.map((pivot) => (
                      <li
                        key={`${pivot.label}-${pivot.target}`}
                        className="py-1.5 flex items-center justify-between gap-3"
                      >
                        <a
                          href={pivot.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-blue-700 dark:text-blue-400 hover:underline shrink-0"
                        >
                          {pivot.label}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {pivot.kind}: {pivot.target}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {rawVisible && row.ipRdap?.raw && (
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Raw IP RDAP Response
            </span>
            <button
              type="button"
              onClick={() => onCopy(`${row.domain}-raw`, JSON.stringify(row.ipRdap?.raw, null, 2))}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {copiedKey === `${row.domain}-raw` ? 'Copied' : 'Copy JSON'}
            </button>
          </div>
          <pre className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-[11px] leading-relaxed text-slate-800 dark:text-slate-200 overflow-x-auto max-h-80">
            {JSON.stringify(row.ipRdap.raw, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
};

interface ExpandedDomainDetailProps {
  row: DomainResult;
  earlierSnapshots: LocalSnapshot[];
  rawVisible: boolean;
  onToggleRaw: () => void;
  onCopy: (key: string, text: string) => void;
  copiedKey: string | null;
  onRerun: () => void;
}

const ExpandedDomainDetail: React.FC<ExpandedDomainDetailProps> = ({
  row,
  earlierSnapshots,
  rawVisible,
  onToggleRaw,
  onCopy,
  copiedKey,
  onRerun,
}) => {
  const allDnsRecords: Array<{ section: string; record: DnsRecord }> = [];
  const order: Array<keyof DomainResult['dnsRecords']> = [
    'A',
    'AAAA',
    'CNAME',
    'MX',
    'NS',
    'TXT',
    'DMARC',
    'SOA',
    'CAA',
    'DS',
  ];
  for (const key of order) {
    for (const rec of row.dnsRecords[key] ?? []) {
      allDnsRecords.push({ section: key === 'DMARC' ? 'DMARC' : rec.type, record: rec });
    }
  }

  const externalLinks = getSafeExternalLinks(row.domain);
  const historyLinks = getDomainHistoryLinks(row.domain);
  const soaEmail = extractSoaEmail(row.dnsRecords.SOA[0]?.data);
  const domainNs =
    row.dnsRecords.NS.length > 0
      ? row.dnsRecords.NS.map((n) => n.data)
      : row.rdap?.nameservers ?? [];
  const reversePivots = getDomainReversePivots({
    domain: row.domain,
    primaryIp: row.dnsRecords.A[0]?.data,
    nameservers: domainNs,
    soaEmail,
    abuseEmail: row.rdap?.abuseEmail,
  });

  return (
    <div className="space-y-6 animate-panel-settle">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
          Checked {formatIsoDateTimeUtc(row.checkedAt)}
          {row.dnsSource && (
            <>
              <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-700">·</span>
              <span>DNS via {row.dnsSource === 'cloudflare' ? 'Cloudflare DoH' : 'Google DoH'}</span>
            </>
          )}
          {row.originalInput && row.originalInput !== row.domain && (
            <>
              <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-700">·</span>
              <span>Input: <span className="font-mono">{row.originalInput}</span></span>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <button
            type="button"
            onClick={onRerun}
            className="inline-flex items-center gap-1 font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            Refresh Domain
          </button>
          {row.rdap?.raw && (
            <button
              type="button"
              onClick={onToggleRaw}
              className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300 hover:underline cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5" />
              {rawVisible ? 'Hide Raw RDAP' : 'Raw RDAP JSON'}
            </button>
          )}
        </div>
      </div>

      {/* Registration & Infrastructure 2-Column Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div>
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3">
            WHOIS / RDAP Registration
          </h3>
          {row.rdap ? (
            <dl className="divide-y divide-slate-200/80 dark:divide-slate-800/80 text-xs">
              {[
                ['Registrar', row.rdap.registrarName ? `${row.rdap.registrarName}${row.rdap.registrarIanaId ? ` (IANA #${row.rdap.registrarIanaId})` : ''}` : '—'],
                ['Registry Domain ID', row.rdap.handle ?? '—'],
                ['Registered (UTC)', formatIsoDateTimeUtc(row.rdap.created)],
                ['Last Updated (UTC)', formatIsoDateTimeUtc(row.rdap.updated)],
                ['Expires (UTC)', formatIsoDateTimeUtc(row.rdap.expires)],
                ['Abuse Contact', [row.rdap.abuseEmail, row.rdap.abusePhone].filter(Boolean).join(' · ') || '—'],
                ['Registrant Org', row.rdap.registrantOrg ?? 'Redacted / Privacy Protected'],
                ['Registrant Country', row.rdap.registrantCountry ?? '—'],
                ['DNSSEC', row.rdap.dnssecSigned === true ? 'Signed (delegationSigned)' : row.rdap.dnssecSigned === false ? 'Unsigned' : 'Unknown'],
                ['WHOIS Port 43', row.rdap.port43 ?? '—'],
              ].map(([label, value]) => (
                <div key={label} className="py-1.5 flex items-start justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400 shrink-0">{label}</dt>
                  <dd className="font-mono text-slate-900 dark:text-slate-100 text-right break-all">
                    {value}
                  </dd>
                </div>
              ))}
              {row.rdap.statuses.length > 0 && (
                <div className="py-2">
                  <dt className="text-slate-500 dark:text-slate-400 mb-1.5">EPP Status Codes</dt>
                  <dd className="space-y-1">
                    {row.rdap.statuses.map((code) => (
                      <div key={code} className="flex flex-wrap items-baseline gap-x-2">
                        <span className="font-mono text-slate-900 dark:text-slate-100">{code}</span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          — {describeEppStatus(code)}
                        </span>
                      </div>
                    ))}
                  </dd>
                </div>
              )}
            </dl>
          ) : (
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {row.rdapError
                ? `RDAP lookup could not complete directly from the browser (${row.rdapError}). Some country-code registries restrict cross-origin browser requests — use the ICANN Lookup link on the right for full registrar records.`
                : 'WHOIS/RDAP lookup was skipped for this run.'}
            </p>
          )}
        </div>

        <div className="space-y-5">
          <div>
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Hosting Network &amp; Mail Security
            </h3>
            <dl className="divide-y divide-slate-200/80 dark:divide-slate-800/80 text-xs">
              {[
                ['Primary IPv4', row.ipInfo?.ip ?? row.dnsRecords.A[0]?.data ?? '—'],
                ['ASN', row.ipInfo?.asn ?? '—'],
                ['Network Org / ISP', row.ipInfo?.org || row.ipInfo?.isp || '—'],
                [
                  'Location',
                  [row.ipInfo?.city, row.ipInfo?.region, row.ipInfo?.country]
                    .filter(Boolean)
                    .join(', ') || '—',
                ],
                ['SPF Policy', row.spfSummary ?? 'Not published'],
                ['DMARC Policy', row.dmarcSummary ?? 'Not published'],
                ['CAA Restrictions', row.dnsRecords.CAA.length > 0 ? `${row.dnsRecords.CAA.length} record(s)` : 'None'],
                ['DNSSEC DS Records', row.dnsRecords.DS.length > 0 ? `${row.dnsRecords.DS.length} record(s)` : 'None'],
              ].map(([label, value]) => (
                <div key={label} className="py-1.5 flex items-start justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400 shrink-0">{label}</dt>
                  <dd className="font-mono text-slate-900 dark:text-slate-100 text-right break-all">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {externalLinks.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
                External Investigation Links
              </h3>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                {externalLinks.map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    {link.label}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Hosting History & Lifecycle Events */}
      <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
        <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
          <History className="w-3.5 h-3.5 text-slate-500" />
          Hosting &amp; Registration History
        </h3>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-3">
          Complete multi-year IP/hosting timelines (passive DNS) require specialized commercial archives that do not expose free browser APIs. Below are all recorded RDAP lifecycle events, any earlier local snapshots saved in this browser, and direct links to historical IP and archive tools.
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          {/* RDAP Events & Local Snapshots */}
          <div className="space-y-3">
            {row.rdap?.events && row.rdap.events.length > 0 && (
              <div>
                <div className="font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Registry Lifecycle Events
                </div>
                <ul className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {row.rdap.events.map((ev, i) => (
                    <li key={`${ev.action}-${i}`} className="py-1 flex items-center justify-between gap-3">
                      <span className="capitalize text-slate-600 dark:text-slate-400">{ev.action}</span>
                      <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatIsoDateTimeUtc(ev.date)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {earlierSnapshots.length > 0 && (
              <div>
                <div className="font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Earlier Local Snapshots (This Browser)
                </div>
                <ul className="space-y-1 text-[11.5px]">
                  {earlierSnapshots.slice(0, 5).map((snap, i) => (
                    <li key={`${snap.checkedAt}-${i}`} className="flex flex-wrap items-center justify-between gap-2 text-slate-600 dark:text-slate-400">
                      <span className="font-mono tabular-nums">{formatIsoDate(snap.checkedAt)}</span>
                      <span className="font-mono text-slate-800 dark:text-slate-200">
                        {snap.ip ?? 'No IP'} {snap.registrarOrNet ? `· ${snap.registrarOrNet}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Direct External Historical Archives */}
          <div>
            <div className="font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              External Historical Archives
            </div>
            <ul className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
              {historyLinks.map((hl) => (
                <li key={hl.label} className="py-1.5 flex items-center justify-between gap-3">
                  <a
                    href={hl.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-blue-700 dark:text-blue-400 hover:underline shrink-0"
                  >
                    {hl.label}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 text-right truncate">
                    {hl.desc}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* One-click Reverse Lookup Pivots */}
        {reversePivots.length > 0 && (
          <div className="mt-5 pt-4 border-t border-slate-200/80 dark:border-slate-800/80">
            <div className="font-medium text-xs text-slate-700 dark:text-slate-300 mb-1.5">
              Reverse Lookup Pivots (Find Related Domains &amp; Shared Infrastructure)
            </div>
            <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mb-2">
              Jump directly to external reverse indexes seeded with this domain’s IP address, nameserver, SOA contact email{soaEmail ? ` (${soaEmail})` : ''}, or abuse contact.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 divide-y sm:divide-y-0 text-xs">
              {reversePivots.map((pivot) => (
                <div
                  key={`${pivot.label}-${pivot.target}`}
                  className="py-1.5 flex items-center justify-between gap-3 border-b border-slate-200/70 dark:border-slate-800/70"
                >
                  <a
                    href={pivot.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-blue-700 dark:text-blue-400 hover:underline shrink-0"
                  >
                    {pivot.label}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <span
                    className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate"
                    title={pivot.target}
                  >
                    {pivot.kind}: {pivot.target}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Complete DNS Record List */}
      <div>
        <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
          DNS Records ({allDnsRecords.length})
        </h3>
        {allDnsRecords.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No public DNS records returned.
          </p>
        ) : (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-medium">
                  <th className="py-2 px-3 w-20">Type</th>
                  <th className="py-2 px-3 w-48">Host</th>
                  <th className="py-2 px-3 w-20">TTL</th>
                  <th className="py-2 px-3">Value</th>
                  <th className="py-2 px-3 w-12 text-right" aria-label="Copy record" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono">
                {allDnsRecords.map((item, idx) => {
                  const key = `${row.domain}-${item.section}-${idx}`;
                  return (
                    <tr key={key}>
                      <td className="py-2 px-3 font-semibold text-blue-700 dark:text-blue-400 whitespace-nowrap">
                        {item.section}
                      </td>
                      <td className="py-2 px-3 text-slate-600 dark:text-slate-400 break-all">
                        {item.record.name}
                      </td>
                      <td className="py-2 px-3 text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {item.record.ttl}s
                      </td>
                      <td className="py-2 px-3 text-slate-900 dark:text-slate-100 break-all">
                        {item.record.data}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => onCopy(key, item.record.data)}
                          title="Copy record value"
                          className="text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                        >
                          {copiedKey === key ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Collapsible Raw RDAP JSON */}
      {rawVisible && row.rdap?.raw && (
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Raw RDAP Response
            </span>
            <button
              type="button"
              onClick={() => onCopy(`${row.domain}-raw`, JSON.stringify(row.rdap?.raw, null, 2))}
              className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              {copiedKey === `${row.domain}-raw` ? 'Copied' : 'Copy JSON'}
            </button>
          </div>
          <pre className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 font-mono text-[11px] leading-relaxed text-slate-800 dark:text-slate-200 overflow-x-auto max-h-80">
            {JSON.stringify(row.rdap.raw, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
};
