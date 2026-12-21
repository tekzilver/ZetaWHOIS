import type { BatchHistoryEntry, ReportMetadata } from '../types/domain';

const HISTORY_KEY = 'zetawhois_history_v1';
const THEME_KEY = 'zetawhois_theme_v1';
const REPORT_META_KEY = 'zetawhois_report_meta_v1';
const MAX_HISTORY_ENTRIES = 15;

export function loadHistory(): BatchHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_HISTORY_ENTRIES) as BatchHistoryEntry[];
  } catch {
    return [];
  }
}

export function saveHistoryEntry(entry: BatchHistoryEntry): BatchHistoryEntry[] {
  const existing = loadHistory();
  // Strip raw RDAP objects before storing in localStorage to stay well under quota
  const compactEntry: BatchHistoryEntry = {
    ...entry,
    results: entry.results.map((r) => ({
      ...r,
      rdap: r.rdap ? { ...r.rdap, raw: undefined } : undefined,
      ipRdap: r.ipRdap ? { ...r.ipRdap, raw: undefined } : undefined,
    })),
  };
  const updated = [compactEntry, ...existing.filter((e) => e.id !== entry.id)].slice(
    0,
    MAX_HISTORY_ENTRIES
  );
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // If quota exceeded, keep only latest 5 entries
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(updated.slice(0, 5)));
      return updated.slice(0, 5);
    } catch {
      return existing;
    }
  }
  return updated;
}

export function deleteHistoryEntry(id: string): BatchHistoryEntry[] {
  const updated = loadHistory().filter((e) => e.id !== id);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage error
  }
  return updated;
}

export function clearAllHistory(): void {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // Ignore storage error
  }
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

export function loadReportMeta(): ReportMetadata {
  try {
    const raw = localStorage.getItem(REPORT_META_KEY);
    if (!raw) return DEFAULT_REPORT_META;
    const parsed = JSON.parse(raw) as Partial<ReportMetadata>;
    return {
      ...DEFAULT_REPORT_META,
      title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title : DEFAULT_REPORT_META.title,
      caseRef: typeof parsed.caseRef === 'string' ? parsed.caseRef : '',
      analystName: typeof parsed.analystName === 'string' ? parsed.analystName : '',
      organization: typeof parsed.organization === 'string' ? parsed.organization : '',
      classification:
        parsed.classification &&
        [
          'Internal Use',
          'TLP:CLEAR',
          'TLP:GREEN',
          'TLP:AMBER',
          'Law Enforcement Sensitive',
        ].includes(parsed.classification)
          ? parsed.classification
          : 'Internal Use',
      notes: typeof parsed.notes === 'string' ? parsed.notes : '',
      layout: parsed.layout === 'dossier' ? 'dossier' : 'summary',
      includeDnsRecords:
        typeof parsed.includeDnsRecords === 'boolean' ? parsed.includeDnsRecords : true,
      includeIntegrityHash:
        typeof parsed.includeIntegrityHash === 'boolean' ? parsed.includeIntegrityHash : true,
    };
  } catch {
    return DEFAULT_REPORT_META;
  }
}

export function saveReportMeta(meta: ReportMetadata): void {
  try {
    localStorage.setItem(REPORT_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage error
  }
}
