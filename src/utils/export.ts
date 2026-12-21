import type { DomainResult, ReportMetadata } from '../types/domain';
import { formatIsoDate, getStatusLabel } from './lookupEngine';

/**
 * Neutralizes spreadsheet formula injection when exporting CSV cells.
 */
function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const trimmed = str.replace(/\r?\n/g, ' | ');
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getSafeFilenameStamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

export function exportResultsAsCsv(results: DomainResult[], caseRef?: string) {
  const headers = [
    'Target',
    'Type',
    'Status',
    'Checked At (UTC)',
    'Registrar / RIR Network',
    'IANA ID / Handle',
    'CIDR / Range',
    'Abuse Email',
    'Abuse Phone',
    'Created',
    'Updated',
    'Expires',
    'Registrant / Org',
    'Country',
    'Statuses',
    'DNSSEC',
    'IPv4 (A)',
    'IPv6 (AAAA)',
    'PTR (Reverse DNS)',
    'ASN',
    'Network Org / ISP',
    'IP Location',
    'Nameservers',
    'MX Records',
    'SPF Summary',
    'DMARC Summary',
    'TXT Records',
    'CAA Records',
    'Notes / Warnings',
  ];

  const rows = results.map((r) => {
    const isIp = r.targetType === 'ip';
    const nsList =
      r.dnsRecords.NS.length > 0
        ? r.dnsRecords.NS.map((x) => x.data)
        : r.rdap?.nameservers ?? [];
    const dnssecText = isIp
      ? 'N/A'
      : r.dnsRecords.DS.length > 0 || r.rdap?.dnssecSigned === true
        ? 'Signed'
        : r.rdap?.dnssecSigned === false
          ? 'Unsigned'
          : 'Unknown';

    return [
      r.domain,
      isIp ? `IP (${(r.ipKind ?? 'ipv4').toUpperCase()})` : 'Domain',
      getStatusLabel(r.status),
      r.checkedAt ?? '',
      isIp
        ? r.ipRdap?.name || r.ipRdap?.rir || r.reservedLabel || ''
        : r.rdap?.registrarName ?? '',
      isIp ? r.ipRdap?.handle ?? '' : r.rdap?.registrarIanaId ?? '',
      isIp ? r.ipRdap?.cidr ?? '' : '',
      isIp ? r.ipRdap?.abuseEmail ?? '' : r.rdap?.abuseEmail ?? '',
      isIp ? r.ipRdap?.abusePhone ?? '' : r.rdap?.abusePhone ?? '',
      formatIsoDate(isIp ? r.ipRdap?.created : r.rdap?.created),
      formatIsoDate(isIp ? r.ipRdap?.updated : r.rdap?.updated),
      isIp ? '' : formatIsoDate(r.rdap?.expires),
      isIp ? r.ipRdap?.orgName ?? r.reservedLabel ?? '' : r.rdap?.registrantOrg ?? '',
      isIp ? r.ipRdap?.country ?? r.ipInfo?.country ?? '' : r.rdap?.registrantCountry ?? '',
      (isIp ? r.ipRdap?.statuses : r.rdap?.statuses ?? [])?.join('; ') ?? '',
      dnssecText,
      isIp ? (r.ipKind === 'ipv4' ? r.domain : '') : r.dnsRecords.A.map((x) => x.data).join('; '),
      isIp ? (r.ipKind === 'ipv6' ? r.domain : '') : r.dnsRecords.AAAA.map((x) => x.data).join('; '),
      (r.dnsRecords.PTR ?? []).map((x) => x.data).join('; '),
      r.ipInfo?.asn ?? '',
      r.ipInfo?.org || r.ipInfo?.isp || '',
      [r.ipInfo?.city, r.ipInfo?.region, r.ipInfo?.country ?? r.ipInfo?.countryCode]
        .filter(Boolean)
        .join(', '),
      nsList.join('; '),
      r.dnsRecords.MX.map((x) => x.data).join('; '),
      isIp ? '' : r.spfSummary ?? 'None',
      isIp ? '' : r.dmarcSummary ?? 'None',
      r.dnsRecords.TXT.map((x) => x.data).join('; '),
      r.dnsRecords.CAA.map((x) => x.data).join('; '),
      [r.errorMessage, r.rdapError, r.reservedLabel, ...r.warnings].filter(Boolean).join('; '),
    ]
      .map(sanitizeCsvCell)
      .join(',');
  });

  const csvContent = `\uFEFF${headers.map(sanitizeCsvCell).join(',')}\r\n${rows.join('\r\n')}`;
  const prefix = caseRef?.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'zetawhois';
  triggerDownload(csvContent, `${prefix}-${getSafeFilenameStamp()}.csv`, 'text/csv;charset=utf-8;');
}

export function exportResultsAsJson(
  results: DomainResult[],
  reportMeta?: Partial<ReportMetadata>,
  sha256?: string
) {
  const payload = {
    generator: 'ZetaWHOIS — Powered by Tekzilver',
    generatedAt: new Date().toISOString(),
    integritySha256: sha256 || undefined,
    report: reportMeta || undefined,
    totalTargets: results.length,
    results: results.map((r) => ({ ...r })),
  };

  const prefix = reportMeta?.caseRef?.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'zetawhois';
  triggerDownload(
    JSON.stringify(payload, null, 2),
    `${prefix}-${getSafeFilenameStamp()}.json`,
    'application/json;charset=utf-8;'
  );
}

export function formatDomainSummaryText(r: DomainResult): string {
  if (r.targetType === 'ip') {
    const ptr = (r.dnsRecords.PTR ?? []).map((p) => p.data).join(', ') || 'None';
    return [
      `IP Address: ${r.domain} (${(r.ipKind ?? 'ipv4').toUpperCase()})`,
      `Status: ${getStatusLabel(r.status)}`,
      `Network / CIDR: ${r.ipRdap?.name ?? r.reservedLabel ?? '—'}${r.ipRdap?.cidr ? ` (${r.ipRdap.cidr})` : ''}`,
      `RIR / Handle: ${[r.ipRdap?.rir, r.ipRdap?.handle].filter(Boolean).join(' · ') || '—'}`,
      `Organization: ${r.ipRdap?.orgName || r.ipInfo?.org || r.ipInfo?.isp || '—'}`,
      `ASN & Location: ${[r.ipInfo?.asn, r.ipInfo?.city, r.ipInfo?.country].filter(Boolean).join(' · ') || '—'}`,
      `Reverse DNS (PTR): ${ptr}`,
      `Abuse Contact: ${r.ipRdap?.abuseEmail ?? '—'}${r.ipRdap?.abusePhone ? ` (${r.ipRdap.abusePhone})` : ''}`,
      `Registered: ${formatIsoDate(r.ipRdap?.created)} | Updated: ${formatIsoDate(r.ipRdap?.updated)}`,
      `Checked (UTC): ${r.checkedAt ?? '—'}`,
    ].join('\n');
  }

  const ns =
    r.dnsRecords.NS.length > 0
      ? r.dnsRecords.NS.map((n) => n.data).join(', ')
      : (r.rdap?.nameservers ?? []).join(', ') || 'None';
  const ips = r.dnsRecords.A.map((a) => a.data).join(', ') || 'None';
  const mx = r.dnsRecords.MX.map((m) => m.data).join(', ') || 'None';
  return [
    `Domain: ${r.domain}`,
    `Status: ${getStatusLabel(r.status)}`,
    `Registrar: ${r.rdap?.registrarName ?? 'Unavailable'}`,
    `Created: ${formatIsoDate(r.rdap?.created)} | Expires: ${formatIsoDate(r.rdap?.expires)}`,
    `Abuse Contact: ${r.rdap?.abuseEmail ?? '—'}${r.rdap?.abusePhone ? ` (${r.rdap.abusePhone})` : ''}`,
    `IPv4: ${ips}${r.ipInfo?.asn ? ` | ${r.ipInfo.asn} ${r.ipInfo.org ?? r.ipInfo.isp ?? ''}` : ''}`,
    `Nameservers: ${ns}`,
    `MX: ${mx}`,
    `SPF: ${r.spfSummary ?? 'None'} | DMARC: ${r.dmarcSummary ?? 'None'} | DNSSEC: ${
      r.dnsRecords.DS.length > 0 || r.rdap?.dnssecSigned ? 'Signed' : 'Unsigned/Unknown'
    }`,
    `Checked (UTC): ${r.checkedAt ?? '—'}`,
  ].join('\n');
}

export async function computeReportSha256(
  results: DomainResult[],
  meta: Pick<ReportMetadata, 'title' | 'caseRef' | 'analystName' | 'organization' | 'classification'>
): Promise<string> {
  const canonical = JSON.stringify({
    meta,
    targets: results.map((r) => ({
      target: r.domain,
      type: r.targetType ?? 'domain',
      status: r.status,
      checkedAt: r.checkedAt,
      registrarOrNet: r.targetType === 'ip' ? r.ipRdap?.name ?? null : r.rdap?.registrarName ?? null,
      cidr: r.ipRdap?.cidr ?? null,
      created: r.targetType === 'ip' ? r.ipRdap?.created ?? null : r.rdap?.created ?? null,
      expires: r.rdap?.expires ?? null,
      a: r.dnsRecords.A.map((x) => x.data),
      aaaa: r.dnsRecords.AAAA.map((x) => x.data),
      ptr: (r.dnsRecords.PTR ?? []).map((x) => x.data),
      ns: r.dnsRecords.NS.map((x) => x.data),
      mx: r.dnsRecords.MX.map((x) => x.data),
      txt: r.dnsRecords.TXT.map((x) => x.data),
      dmarc: r.dnsRecords.DMARC.map((x) => x.data),
    })),
  });

  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return 'SHA-256 unavailable in this browser context';
  }

  const encoded = new TextEncoder().encode(canonical);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
