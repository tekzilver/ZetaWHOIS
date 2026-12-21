import type { BatchHistoryEntry, ReportMetadata } from '../types/domain';

const THEME_KEY = 'zetawhois_theme_v1';
const LEGACY_SENSITIVE_KEYS = [
  'zetawhois_history_v1',
  'zetawhois_report_meta_v1',
  'zetawhois_rdap_bootstrap_v1',
];
const MAX_HISTORY_ENTRIES = 15;

export const DEFAULT_REPORT_META: ReportMetadata = {
  title: 'Domain Intelligence & WHOIS Report',
  caseRef: '',
  analystName: '',
  organization: '',
  classification: 'Internal Use',
  notes: '',
  layout: 'summary',
  includeDnsRecords: true,
  includeIntegrityHash: true,
};

/**
 * Removes any legacy history, report metadata, or RDAP cache entries
 * that older versions of ZetaWHOIS may have saved in browser storage.
 */
export function purgeSensitiveBrowserData(): void {
  try {
    for (const key of LEGACY_SENSITIVE_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors (e.g. restricted private mode)
  }
  try {
    for (const key of LEGACY_SENSITIVE_KEYS) {
      sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors
  }
}

/**
 * Strict privacy mode: lookup history is kept in memory only and never
 * persisted to localStorage, sessionStorage, cookies, or any database.
 * Closing or refreshing the browser permanently erases everything.
 */
export function appendSessionHistory(
  existing: BatchHistoryEntry[],
  entry: BatchHistoryEntry
): BatchHistoryEntry[] {
  const compactEntry: BatchHistoryEntry = {
    ...entry,
    results: entry.results.map((r) => ({
      ...r,
      rdap: r.rdap ? { ...r.rdap, raw: undefined } : undefined,
      ipRdap: r.ipRdap ? { ...r.ipRdap, raw: undefined } : undefined,
    })),
  };
  return [compactEntry, ...existing.filter((e) => e.id !== entry.id)].slice(
    0,
    MAX_HISTORY_ENTRIES
  );
}

export function loadTheme(): 'light' | 'dark' {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
  } catch {
    // Ignore storage error
  }
  return 'light';
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore storage error
  }
}
