export type DnsRecordType =
  | 'A'
  | 'AAAA'
  | 'CNAME'
  | 'MX'
  | 'NS'
  | 'TXT'
  | 'SOA'
  | 'CAA'
  | 'DS'
  | 'PTR';

export type TargetType = 'domain' | 'ip';

export interface DnsRecord {
  name: string;
  type: DnsRecordType;
  ttl: number;
  data: string;
  priority?: number;
  source: 'cloudflare' | 'google';
}

export interface RdapEvent {
  action: string;
  date: string;
}

export interface RdapContact {
  role: string;
  name?: string;
  organization?: string;
  email?: string;
  phone?: string;
  country?: string;
}

export interface RdapData {
  sourceUrl: string;
  port43?: string;
  handle?: string;
  ldhName?: string;
  unicodeName?: string;
  statuses: string[];
  created?: string;
  updated?: string;
  expires?: string;
  lastRdapUpdate?: string;
  events?: RdapEvent[];
  registrarName?: string;
  registrarIanaId?: string;
  registrarUrl?: string;
  abuseEmail?: string;
  abusePhone?: string;
  registrantOrg?: string;
  registrantCountry?: string;
  nameservers: string[];
  dnssecSigned?: boolean;
  contacts: RdapContact[];
  raw?: Record<string, unknown>;
}

export interface IpRdapData {
  sourceUrl: string;
  port43?: string;
  handle?: string;
  parentHandle?: string;
  name?: string;
  type?: string;
  country?: string;
  startAddress?: string;
  endAddress?: string;
  cidr?: string;
  ipVersion?: string;
  statuses: string[];
  created?: string;
  updated?: string;
  lastRdapUpdate?: string;
  events?: RdapEvent[];
  orgName?: string;
  abuseEmail?: string;
  abusePhone?: string;
  rir?: string;
  contacts: RdapContact[];
  raw?: Record<string, unknown>;
}

export interface IpInfo {
  ip: string;
  asn?: string;
  org?: string;
  isp?: string;
  country?: string;
  countryCode?: string;
  city?: string;
  region?: string;
  timezone?: string;
  source: string;
}

export type DomainStatus =
  | 'queued'
  | 'scanning'
  | 'resolved'
  | 'partial'
  | 'nxdomain'
  | 'error';

export interface DomainResult {
  domain: string;
  originalInput: string;
  targetType?: TargetType;
  ipKind?: 'ipv4' | 'ipv6';
  reservedLabel?: string;
  status: DomainStatus;
  checkedAt?: string;
  durationMs?: number;
  dnsStatus?: number;
  dnsSource?: 'cloudflare' | 'google';
  dnsRecords: {
    A: DnsRecord[];
    AAAA: DnsRecord[];
    CNAME: DnsRecord[];
    MX: DnsRecord[];
    NS: DnsRecord[];
    TXT: DnsRecord[];
    SOA: DnsRecord[];
    CAA: DnsRecord[];
    DS: DnsRecord[];
    DMARC: DnsRecord[];
    PTR?: DnsRecord[];
  };
  spfSummary?: string;
  dmarcSummary?: string;
  rdap?: RdapData;
  ipRdap?: IpRdapData;
  rdapError?: string;
  ipInfo?: IpInfo;
  ipError?: string;
  errorMessage?: string;
  warnings: string[];
}

export interface LookupOptions {
  concurrency: 2 | 4 | 6;
  includeIpGeo: boolean;
  includeSecurityRecords: boolean;
  includeRdap: boolean;
}

export interface BatchHistoryEntry {
  id: string;
  createdAt: string;
  label: string;
  domainCount: number;
  resolvedCount: number;
  errorCount: number;
  results: DomainResult[];
}

export interface ReportMetadata {
  title: string;
  caseRef: string;
  analystName: string;
  organization: string;
  classification:
    | 'Internal Use'
    | 'TLP:CLEAR'
    | 'TLP:GREEN'
    | 'TLP:AMBER'
    | 'Law Enforcement Sensitive';
  notes: string;
  layout: 'summary' | 'dossier';
  includeDnsRecords: boolean;
  includeIntegrityHash: boolean;
}

export type ActiveView =
  | 'lookup'
  | 'results'
  | 'report'
  | 'history'
  | 'guide'
  | 'privacy'
  | 'disclaimer';

export interface InvalidInputEntry {
  raw: string;
  reason: string;
}

export interface ParsedTarget {
  domain: string;
  original: string;
  targetType: TargetType;
}

export interface ParseSummary {
  valid: ParsedTarget[];
  domainCount: number;
  ipCount: number;
  duplicates: string[];
  invalid: InvalidInputEntry[];
  truncatedCount: number;
}
