import type {
  DnsRecord,
  DnsRecordType,
  DomainResult,
  IpInfo,
  IpRdapData,
  LookupOptions,
  ParsedTarget,
  RdapContact,
  RdapData,
  RdapEvent,
} from '../types/domain';
import {
  classifyReservedIp,
  ipToPtrName,
  isPublicIp,
  isPublicIpv4,
  isValidIpv6,
} from './sanitizer';

const DNS_TYPE_MAP: Record<number, DnsRecordType> = {
  1: 'A',
  2: 'NS',
  5: 'CNAME',
  6: 'SOA',
  12: 'PTR',
  15: 'MX',
  16: 'TXT',
  28: 'AAAA',
  43: 'DS',
  257: 'CAA',
};

const BUILTIN_RDAP_SERVERS: Record<string, string> = {
  com: 'https://rdap.verisign.com/com/v1/',
  net: 'https://rdap.verisign.com/net/v1/',
  org: 'https://rdap.publicinterestregistry.org/rdap/',
  info: 'https://rdap.identitydigital.services/rdap/',
  io: 'https://rdap.identitydigital.services/rdap/',
  me: 'https://rdap.identitydigital.services/rdap/',
  ai: 'https://rdap.identitydigital.services/rdap/',
  cloud: 'https://rdap.registry.cloud/rdap/',
  app: 'https://pubapi.registry.google/rdap/',
  dev: 'https://pubapi.registry.google/rdap/',
  page: 'https://pubapi.registry.google/rdap/',
  gov: 'https://rdap.nic.gov/rdap/',
  edu: 'https://rdap.educause.edu/',
  uk: 'https://rdap.nominet.uk/uk/',
  ca: 'https://rdap.ca.fury.ca/rdap/',
  in: 'https://rdap.registry.in/rdap/',
  fr: 'https://rdap.nic.fr/',
  nl: 'https://rdap.sidn.nl/',
  br: 'https://rdap.registro.br/',
  cz: 'https://rdap.nic.cz/',
  pl: 'https://rdap.dns.pl/',
  au: 'https://rdap.identitydigital.services/rdap/',
  xyz: 'https://rdap.centralnic.com/xyz/',
  online: 'https://rdap.centralnic.com/online/',
  site: 'https://rdap.centralnic.com/site/',
  tech: 'https://rdap.centralnic.com/tech/',
  shop: 'https://rdap.gmoregistry.net/rdap/',
  biz: 'https://rdap.nic.biz/',
  us: 'https://rdap.nic.us/',
  cc: 'https://tld-rdap.verisign.com/cc/v1/',
  tv: 'https://rdap.nic.tv/',
  co: 'https://rdap.nic.co/',
};

const RDAP_CACHE_KEY = 'zetawhois_rdap_bootstrap_v1';
const RDAP_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

let memoryRdapBootstrap: Record<string, string> | null = null;
let bootstrapPromise: Promise<Record<string, string>> | null = null;

interface DohAnswer {
  name?: string;
  type?: number;
  TTL?: number;
  data?: string;
}

interface DohResponse {
  Status?: number;
  Answer?: DohAnswer[];
}

function emptyDnsRecords(): DomainResult['dnsRecords'] {
  return {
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
  };
}

async function fetchJsonWithTimeout<T>(
  url: string,
  options: { timeoutMs?: number; headers?: Record<string, string>; signal?: AbortSignal } = {}
): Promise<T> {
  const { timeoutMs = 10000, headers = {}, signal } = options;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

  const onParentAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      window.clearTimeout(timeoutId);
      throw new DOMException('Aborted', 'AbortError');
    }
    signal.addEventListener('abort', onParentAbort, { once: true });
  }

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers,
      signal: controller.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener('abort', onParentAbort);
    }
  }
}

async function queryDohRecord(
  qname: string,
  type: DnsRecordType,
  signal?: AbortSignal
): Promise<{ status: number; records: DnsRecord[]; source: 'cloudflare' | 'google' }> {
  const encodedName = encodeURIComponent(qname);
  const endpoints: Array<{ source: 'cloudflare' | 'google'; url: string }> = [
    {
      source: 'cloudflare',
      url: `https://cloudflare-dns.com/dns-query?name=${encodedName}&type=${type}`,
    },
    {
      source: 'google',
      url: `https://dns.google/resolve?name=${encodedName}&type=${type}`,
    },
  ];

  let lastErr: unknown = null;
  for (const ep of endpoints) {
    try {
      const json = await fetchJsonWithTimeout<DohResponse>(ep.url, {
        timeoutMs: 8500,
        headers: { Accept: 'application/dns-json' },
        signal,
      });

      const status = typeof json.Status === 'number' ? json.Status : 0;
      const records: DnsRecord[] = [];

      if (Array.isArray(json.Answer)) {
        for (const ans of json.Answer) {
          const mappedType = ans.type ? DNS_TYPE_MAP[ans.type] : undefined;
          if (mappedType !== type || typeof ans.data !== 'string') continue;

          const cleanedData = cleanDnsData(type, ans.data);
          let priority: number | undefined;
          if (type === 'MX') {
            const match = cleanedData.match(/^(\d+)\s+(.+)$/);
            if (match) priority = Number(match[1]);
          }

          records.push({
            name: (ans.name ?? qname).replace(/\.$/, ''),
            type,
            ttl: typeof ans.TTL === 'number' ? ans.TTL : 0,
            data: cleanedData,
            priority,
            source: ep.source,
          });
        }
      }

      if (type === 'MX') {
        records.sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999));
      }

      return { status, records, source: ep.source };
    } catch (err) {
      if (signal?.aborted) throw err;
      lastErr = err;
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('DNS query failed');
}

function cleanDnsData(type: DnsRecordType, data: string): string {
  const trimmed = data.trim();
  if (type === 'TXT') {
    return trimmed.replace(/^"|"$/g, '').replace(/"\s+"/g, '').trim();
  }
  if (type === 'NS' || type === 'CNAME' || type === 'PTR') {
    return trimmed.replace(/\.$/, '').toLowerCase();
  }
  if (type === 'MX') {
    const parts = trimmed.split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0]} ${parts.slice(1).join(' ').replace(/\.$/, '').toLowerCase()}`;
    }
  }
  return trimmed;
}

async function getRdapBootstrapMap(signal?: AbortSignal): Promise<Record<string, string>> {
  if (memoryRdapBootstrap) return memoryRdapBootstrap;

  try {
    const cached = localStorage.getItem(RDAP_CACHE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached) as { ts?: number; map?: Record<string, string> };
      if (
        parsed &&
        typeof parsed.ts === 'number' &&
        Date.now() - parsed.ts < RDAP_CACHE_TTL_MS &&
        parsed.map &&
        typeof parsed.map === 'object'
      ) {
        memoryRdapBootstrap = { ...BUILTIN_RDAP_SERVERS, ...parsed.map };
        return memoryRdapBootstrap;
      }
    }
  } catch {
    // Ignore storage errors
  }

  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      try {
        const data = await fetchJsonWithTimeout<{ services?: Array<[string[], string[]]> }>(
          'https://data.iana.org/rdap/dns.json',
          { timeoutMs: 7000, signal }
        );
        const map: Record<string, string> = {};
        if (Array.isArray(data.services)) {
          for (const service of data.services) {
            if (!Array.isArray(service) || service.length < 2) continue;
            const [tlds, urls] = service;
            const httpsUrl = Array.isArray(urls)
              ? urls.find((u) => typeof u === 'string' && u.startsWith('https://'))
              : undefined;
            if (!httpsUrl || !Array.isArray(tlds)) continue;
            const normalizedUrl = httpsUrl.endsWith('/') ? httpsUrl : `${httpsUrl}/`;
            for (const tld of tlds) {
              if (typeof tld === 'string') {
                map[tld.toLowerCase()] = normalizedUrl;
              }
            }
          }
        }
        try {
          localStorage.setItem(RDAP_CACHE_KEY, JSON.stringify({ ts: Date.now(), map }));
        } catch {
          // Ignore quota errors
        }
        memoryRdapBootstrap = { ...BUILTIN_RDAP_SERVERS, ...map };
        return memoryRdapBootstrap;
      } catch {
        memoryRdapBootstrap = { ...BUILTIN_RDAP_SERVERS };
        return memoryRdapBootstrap;
      } finally {
        bootstrapPromise = null;
      }
    })();
  }

  return bootstrapPromise;
}

function getRdapCandidateDomains(domain: string): string[] {
  const parts = domain.split('.');
  const candidates = [domain];
  if (parts.length > 2) {
    const lastTwo = parts.slice(-2).join('.');
    const multiPartTlds = new Set([
      'co.uk', 'org.uk', 'gov.uk', 'ac.uk', 'net.uk',
      'com.au', 'net.au', 'org.au', 'gov.au', 'edu.au',
      'co.in', 'net.in', 'org.in', 'gov.in', 'nic.in',
      'co.nz', 'co.jp', 'com.br', 'co.za', 'com.sg',
      'com.mx', 'com.tr', 'com.cn', 'co.kr',
    ]);
    if (multiPartTlds.has(lastTwo) && parts.length > 3) {
      candidates.push(parts.slice(-3).join('.'));
    } else if (!multiPartTlds.has(lastTwo)) {
      candidates.push(parts.slice(-2).join('.'));
    }
  }
  return Array.from(new Set(candidates));
}

function readVcardField(vcardArray: unknown, fieldName: string): string | undefined {
  if (!Array.isArray(vcardArray) || vcardArray.length < 2 || !Array.isArray(vcardArray[1])) {
    return undefined;
  }
  const entries = vcardArray[1] as unknown[];
  for (const entry of entries) {
    if (!Array.isArray(entry) || entry.length < 4) continue;
    const key = String(entry[0] ?? '').toLowerCase();
    if (key !== fieldName.toLowerCase()) continue;
    const val = entry[3];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
    if (Array.isArray(val)) {
      const joined = val.filter((x) => typeof x === 'string' && x.trim()).join(', ');
      if (joined) return joined;
    }
  }
  return undefined;
}

function readVcardCountry(vcardArray: unknown): string | undefined {
  if (!Array.isArray(vcardArray) || vcardArray.length < 2 || !Array.isArray(vcardArray[1])) {
    return undefined;
  }
  const entries = vcardArray[1] as unknown[];
  for (const entry of entries) {
    if (!Array.isArray(entry) || entry.length < 4) continue;
    if (String(entry[0] ?? '').toLowerCase() === 'adr') {
      const meta = entry[1];
      if (meta && typeof meta === 'object' && 'label' in meta) {
        const label = String((meta as Record<string, unknown>).label ?? '').trim();
        if (label) {
          const lines = label.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          if (lines.length > 0) return lines[lines.length - 1];
        }
      }
      const adrVal = entry[3];
      if (Array.isArray(adrVal) && adrVal.length >= 7) {
        const country = String(adrVal[6] ?? '').trim();
        if (country) return country;
      }
    }
  }
  return undefined;
}

function extractRdapEvents(raw: Record<string, unknown>): RdapEvent[] {
  const events: RdapEvent[] = [];
  if (Array.isArray(raw.events)) {
    for (const ev of raw.events) {
      if (!ev || typeof ev !== 'object') continue;
      const e = ev as Record<string, unknown>;
      if (typeof e.eventAction === 'string' && typeof e.eventDate === 'string') {
        events.push({ action: e.eventAction, date: e.eventDate });
      }
    }
  }
  events.sort((a, b) => a.date.localeCompare(b.date));
  return events;
}

function extractEntities(raw: Record<string, unknown>) {
  let registrarName: string | undefined;
  let registrarIanaId: string | undefined;
  let registrarUrl: string | undefined;
  let abuseEmail: string | undefined;
  let abusePhone: string | undefined;
  let registrantOrg: string | undefined;
  let registrantCountry: string | undefined;
  const contacts: RdapContact[] = [];

  const walkEntities = (entities: unknown[]) => {
    for (const item of entities) {
      if (!item || typeof item !== 'object') continue;
      const ent = item as Record<string, unknown>;
      const roles = Array.isArray(ent.roles)
        ? ent.roles.filter((r): r is string => typeof r === 'string').map((r) => r.toLowerCase())
        : [];
      const fn = readVcardField(ent.vcardArray, 'fn');
      const org = readVcardField(ent.vcardArray, 'org');
      const email = readVcardField(ent.vcardArray, 'email');
      const tel = readVcardField(ent.vcardArray, 'tel')?.replace(/^tel:/i, '');
      const country = readVcardCountry(ent.vcardArray);

      if (roles.includes('registrar')) {
        if (!registrarName) registrarName = fn || org;
        if (Array.isArray(ent.publicIds)) {
          for (const pid of ent.publicIds) {
            if (pid && typeof pid === 'object') {
              const p = pid as Record<string, unknown>;
              if (
                typeof p.type === 'string' &&
                p.type.toLowerCase().includes('iana') &&
                typeof p.identifier === 'string'
              ) {
                registrarIanaId = p.identifier;
              }
            }
          }
        }
        if (Array.isArray(ent.links)) {
          for (const link of ent.links) {
            if (link && typeof link === 'object') {
              const l = link as Record<string, unknown>;
              if (
                typeof l.href === 'string' &&
                l.href.startsWith('https://') &&
                (l.rel === 'about' || l.rel === 'self' || !registrarUrl)
              ) {
                registrarUrl = l.href;
              }
            }
          }
        }
      }

      if (roles.includes('abuse')) {
        if (email && !abuseEmail) abuseEmail = email;
        if (tel && !abusePhone) abusePhone = tel;
      }

      if (roles.includes('registrant')) {
        if (!registrantOrg && (org || fn)) registrantOrg = org || fn;
        if (!registrantCountry && country) registrantCountry = country;
      }

      if (roles.length > 0 && (fn || org || email || tel || country)) {
        contacts.push({
          role: roles.join(', '),
          name: fn,
          organization: org,
          email,
          phone: tel,
          country,
        });
      }

      if (Array.isArray(ent.entities)) {
        walkEntities(ent.entities);
      }
    }
  };

  if (Array.isArray(raw.entities)) {
    walkEntities(raw.entities);
  }

  return {
    registrarName,
    registrarIanaId,
    registrarUrl,
    abuseEmail,
    abusePhone,
    registrantOrg,
    registrantCountry,
    contacts,
  };
}

function parseRdapResponse(raw: Record<string, unknown>, sourceUrl: string): RdapData {
  const statuses = Array.isArray(raw.status)
    ? raw.status.filter((s): s is string => typeof s === 'string')
    : [];

  const events = extractRdapEvents(raw);
  let created: string | undefined;
  let updated: string | undefined;
  let expires: string | undefined;
  let lastRdapUpdate: string | undefined;

  for (const ev of events) {
    const action = ev.action.toLowerCase();
    if (action === 'registration') created = ev.date;
    else if (action === 'last changed' || action === 'last update') updated = ev.date;
    else if (action === 'expiration') expires = ev.date;
    else if (action === 'last update of rdap database') lastRdapUpdate = ev.date;
  }

  const ent = extractEntities(raw);

  const nameservers: string[] = [];
  if (Array.isArray(raw.nameservers)) {
    for (const ns of raw.nameservers) {
      if (ns && typeof ns === 'object') {
        const ldh = (ns as Record<string, unknown>).ldhName;
        if (typeof ldh === 'string' && ldh.trim()) {
          nameservers.push(ldh.trim().replace(/\.$/, '').toLowerCase());
        }
      }
    }
  }

  let dnssecSigned: boolean | undefined;
  if (raw.secureDNS && typeof raw.secureDNS === 'object') {
    const sec = raw.secureDNS as Record<string, unknown>;
    if (typeof sec.delegationSigned === 'boolean') {
      dnssecSigned = sec.delegationSigned;
    }
  }

  return {
    sourceUrl,
    port43: typeof raw.port43 === 'string' ? raw.port43 : undefined,
    handle: typeof raw.handle === 'string' ? raw.handle : undefined,
    ldhName: typeof raw.ldhName === 'string' ? raw.ldhName : undefined,
    unicodeName: typeof raw.unicodeName === 'string' ? raw.unicodeName : undefined,
    statuses,
    created,
    updated,
    expires,
    lastRdapUpdate,
    events,
    ...ent,
    nameservers: Array.from(new Set(nameservers)),
    dnssecSigned,
    raw,
  };
}

function detectRir(sourceUrl: string, port43?: string): string | undefined {
  const text = `${sourceUrl} ${port43 ?? ''}`.toLowerCase();
  if (text.includes('arin')) return 'ARIN (North America)';
  if (text.includes('ripe')) return 'RIPE NCC (Europe / ME / CA)';
  if (text.includes('apnic')) return 'APNIC (Asia-Pacific)';
  if (text.includes('lacnic')) return 'LACNIC (Latin America)';
  if (text.includes('afrinic')) return 'AFRINIC (Africa)';
  return undefined;
}

function parseIpRdapResponse(raw: Record<string, unknown>, sourceUrl: string): IpRdapData {
  const statuses = Array.isArray(raw.status)
    ? raw.status.filter((s): s is string => typeof s === 'string')
    : [];

  const events = extractRdapEvents(raw);
  let created: string | undefined;
  let updated: string | undefined;
  let lastRdapUpdate: string | undefined;
  for (const ev of events) {
    const action = ev.action.toLowerCase();
    if (action === 'registration') created = ev.date;
    else if (action === 'last changed' || action === 'last update') updated = ev.date;
    else if (action === 'last update of rdap database') lastRdapUpdate = ev.date;
  }

  const ent = extractEntities(raw);
  const port43 = typeof raw.port43 === 'string' ? raw.port43 : undefined;

  let cidr: string | undefined;
  if (Array.isArray(raw.cidr0_cidrs) && raw.cidr0_cidrs.length > 0) {
    const first = raw.cidr0_cidrs[0] as Record<string, unknown>;
    const prefix = first.v4prefix ?? first.v6prefix;
    const len = first.length;
    if (typeof prefix === 'string' && (typeof len === 'number' || typeof len === 'string')) {
      cidr = `${prefix}/${len}`;
    }
  }

  const startAddress = typeof raw.startAddress === 'string' ? raw.startAddress : undefined;
  const endAddress = typeof raw.endAddress === 'string' ? raw.endAddress : undefined;
  if (!cidr && startAddress && endAddress) {
    cidr = `${startAddress} – ${endAddress}`;
  }

  return {
    sourceUrl,
    port43,
    handle: typeof raw.handle === 'string' ? raw.handle : undefined,
    parentHandle: typeof raw.parentHandle === 'string' ? raw.parentHandle : undefined,
    name: typeof raw.name === 'string' ? raw.name : undefined,
    type: typeof raw.type === 'string' ? raw.type : undefined,
    country: typeof raw.country === 'string' ? raw.country : ent.registrantCountry,
    startAddress,
    endAddress,
    cidr,
    ipVersion: typeof raw.ipVersion === 'string' ? raw.ipVersion : undefined,
    statuses,
    created,
    updated,
    lastRdapUpdate,
    events,
    orgName: ent.registrantOrg || ent.contacts[0]?.organization || ent.contacts[0]?.name,
    abuseEmail: ent.abuseEmail,
    abusePhone: ent.abusePhone,
    rir: detectRir(sourceUrl, port43),
    contacts: ent.contacts,
    raw,
  };
}

async function queryRdap(domain: string, signal?: AbortSignal): Promise<RdapData> {
  const bootstrap = await getRdapBootstrapMap(signal);
  const candidates = getRdapCandidateDomains(domain);
  const urlsToTry: string[] = [];

  for (const cand of candidates) {
    const tld = cand.split('.').pop()?.toLowerCase() ?? '';
    const base = bootstrap[tld];
    if (base) {
      urlsToTry.push(`${base}domain/${encodeURIComponent(cand)}`);
    }
    urlsToTry.push(`https://rdap.org/domain/${encodeURIComponent(cand)}`);
  }

  const uniqueUrls = Array.from(new Set(urlsToTry));
  let lastError: Error | null = null;

  for (const url of uniqueUrls) {
    try {
      const raw = await fetchJsonWithTimeout<Record<string, unknown>>(url, {
        timeoutMs: 9000,
        headers: { Accept: 'application/rdap+json, application/json' },
        signal,
      });
      if (raw && typeof raw === 'object') {
        return parseRdapResponse(raw, url);
      }
    } catch (err) {
      if (signal?.aborted) throw err;
      lastError = err instanceof Error ? err : new Error('RDAP fetch failed');
    }
  }

  throw lastError ?? new Error('RDAP record unavailable for this registry');
}

async function queryIpRdap(ip: string, signal?: AbortSignal): Promise<IpRdapData> {
  const encoded = encodeURIComponent(ip);
  const endpoints = [
    `https://rdap.org/ip/${encoded}`,
    `https://rdap.arin.net/registry/ip/${encoded}`,
  ];
  let lastError: Error | null = null;
  for (const url of endpoints) {
    try {
      const raw = await fetchJsonWithTimeout<Record<string, unknown>>(url, {
        timeoutMs: 9500,
        headers: { Accept: 'application/rdap+json, application/json' },
        signal,
      });
      if (raw && typeof raw === 'object') {
        return parseIpRdapResponse(raw, url);
      }
    } catch (err) {
      if (signal?.aborted) throw err;
      lastError = err instanceof Error ? err : new Error('IP RDAP fetch failed');
    }
  }
  throw lastError ?? new Error('IP RDAP record unavailable');
}

async function queryIpInfo(ip: string, signal?: AbortSignal): Promise<IpInfo> {
  if (!isPublicIp(ip)) {
    throw new Error('Non-public IP address');
  }

  try {
    const data = await fetchJsonWithTimeout<Record<string, unknown>>(
      `https://ipwho.is/${encodeURIComponent(ip)}`,
      { timeoutMs: 6500, signal }
    );
    if (data && data.success !== false) {
      const conn =
        data.connection && typeof data.connection === 'object'
          ? (data.connection as Record<string, unknown>)
          : {};
      const tz =
        data.timezone && typeof data.timezone === 'object'
          ? ((data.timezone as Record<string, unknown>).id as string | undefined)
          : undefined;
      const asnNum =
        typeof conn.asn === 'number' || typeof conn.asn === 'string'
          ? `AS${String(conn.asn).replace(/^AS/i, '')}`
          : undefined;
      return {
        ip,
        asn: asnNum,
        org: typeof conn.org === 'string' ? conn.org : undefined,
        isp: typeof conn.isp === 'string' ? conn.isp : undefined,
        country: typeof data.country === 'string' ? data.country : undefined,
        countryCode: typeof data.country_code === 'string' ? data.country_code : undefined,
        city: typeof data.city === 'string' ? data.city : undefined,
        region: typeof data.region === 'string' ? data.region : undefined,
        timezone: typeof tz === 'string' ? tz : undefined,
        source: 'ipwho.is',
      };
    }
  } catch (err) {
    if (signal?.aborted) throw err;
  }

  const rdap = await fetchJsonWithTimeout<Record<string, unknown>>(
    `https://rdap.org/ip/${encodeURIComponent(ip)}`,
    { timeoutMs: 7000, headers: { Accept: 'application/rdap+json, application/json' }, signal }
  );
  return {
    ip,
    org: typeof rdap.name === 'string' ? rdap.name : undefined,
    countryCode: typeof rdap.country === 'string' ? rdap.country : undefined,
    source: 'rdap.org',
  };
}

function summarizeSpf(txtRecords: DnsRecord[]): string | undefined {
  const spf = txtRecords.find((r) => r.data.toLowerCase().startsWith('v=spf1'));
  if (!spf) return undefined;
  const d = spf.data.toLowerCase();
  if (d.includes('-all')) return 'Strict (-all)';
  if (d.includes('~all')) return 'Softfail (~all)';
  if (d.includes('?all')) return 'Neutral (?all)';
  if (d.includes('+all')) return 'Permissive (+all)';
  return 'Present';
}

function summarizeDmarc(dmarcRecords: DnsRecord[]): string | undefined {
  const rec = dmarcRecords.find((r) => r.data.toLowerCase().includes('v=dmarc1'));
  if (!rec) return undefined;
  const match = rec.data.match(/;\s*p=([a-z]+)/i) || rec.data.match(/\bp=([a-z]+)/i);
  if (match && match[1]) {
    const policy = match[1].toLowerCase();
    return policy.charAt(0).toUpperCase() + policy.slice(1);
  }
  return 'Present';
}

export async function lookupSingleIp(
  ip: string,
  originalInput: string,
  options: LookupOptions,
  signal?: AbortSignal
): Promise<DomainResult> {
  const startedAt = performance.now();
  const ipKind: 'ipv4' | 'ipv6' = isValidIpv6(ip) ? 'ipv6' : 'ipv4';
  const reservedLabel = classifyReservedIp(ip) ?? undefined;

  const result: DomainResult = {
    domain: ip,
    originalInput,
    targetType: 'ip',
    ipKind,
    reservedLabel,
    status: 'scanning',
    checkedAt: new Date().toISOString(),
    dnsRecords: emptyDnsRecords(),
    warnings: [],
  };

  // Never send private/loopback/reserved IPs to external third-party registries
  if (reservedLabel) {
    result.status = 'resolved';
    result.ipInfo = {
      ip,
      org: reservedLabel,
      source: 'local-rfc-check',
    };
    result.durationMs = Math.round(performance.now() - startedAt);
    return result;
  }

  const ptrName = ipToPtrName(ip);
  const ptrPromise = ptrName
    ? queryDohRecord(ptrName, 'PTR', signal)
        .then((res) => ({ ok: true as const, res }))
        .catch((err) => {
          if (signal?.aborted) throw err;
          return { ok: false as const, err };
        })
    : Promise.resolve(null);

  const rdapPromise = options.includeRdap
    ? queryIpRdap(ip, signal)
        .then((data) => ({ ok: true as const, data }))
        .catch((err) => {
          if (signal?.aborted) throw err;
          return {
            ok: false as const,
            error: err instanceof Error ? err.message : 'IP RDAP lookup failed',
          };
        })
    : Promise.resolve(null);

  const geoPromise = options.includeIpGeo
    ? queryIpInfo(ip, signal)
        .then((info) => ({ ok: true as const, info }))
        .catch((err) => {
          if (signal?.aborted) throw err;
          return {
            ok: false as const,
            error: err instanceof Error ? err.message : 'IP geo lookup failed',
          };
        })
    : Promise.resolve(null);

  const [ptrSettled, rdapSettled, geoSettled] = await Promise.all([
    ptrPromise,
    rdapPromise,
    geoPromise,
  ]);

  if (ptrSettled && ptrSettled.ok) {
    result.dnsRecords.PTR = ptrSettled.res.records;
    result.dnsSource = ptrSettled.res.source;
    result.dnsStatus = ptrSettled.res.status;
  } else if (ptrSettled) {
    result.warnings.push('PTR reverse DNS lookup unavailable');
  }

  if (rdapSettled) {
    if (rdapSettled.ok) {
      result.ipRdap = rdapSettled.data;
    } else {
      result.rdapError = rdapSettled.error;
      result.warnings.push('IP WHOIS/RDAP unavailable');
    }
  }

  if (geoSettled) {
    if (geoSettled.ok) {
      result.ipInfo = geoSettled.info;
    } else {
      result.ipError = geoSettled.error;
    }
  }

  if (!result.ipInfo && result.ipRdap) {
    result.ipInfo = {
      ip,
      org: result.ipRdap.orgName || result.ipRdap.name,
      countryCode: result.ipRdap.country,
      source: result.ipRdap.rir ?? 'RDAP',
    };
  }

  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  if (result.ipRdap || result.ipInfo || (result.dnsRecords.PTR?.length ?? 0) > 0) {
    result.status = result.rdapError && options.includeRdap ? 'partial' : 'resolved';
  } else {
    result.status = 'error';
    result.errorMessage = 'Unable to retrieve WHOIS/RDAP or network details for this IP address.';
  }

  result.durationMs = Math.round(performance.now() - startedAt);
  return result;
}

export async function lookupSingleDomain(
  domain: string,
  originalInput: string,
  options: LookupOptions,
  signal?: AbortSignal
): Promise<DomainResult> {
  const startedAt = performance.now();
  const result: DomainResult = {
    domain,
    originalInput,
    targetType: 'domain',
    status: 'scanning',
    checkedAt: new Date().toISOString(),
    dnsRecords: emptyDnsRecords(),
    warnings: [],
  };

  const baseDnsTypes: DnsRecordType[] = ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT', 'SOA'];
  const dnsTypes: DnsRecordType[] = options.includeSecurityRecords
    ? [...baseDnsTypes, 'CAA', 'DS']
    : baseDnsTypes;

  const dnsPromises = dnsTypes.map(async (t) => {
    try {
      const res = await queryDohRecord(domain, t, signal);
      return { type: t, ok: true as const, res };
    } catch (err) {
      if (signal?.aborted) throw err;
      return { type: t, ok: false as const, err };
    }
  });

  const dmarcPromise = options.includeSecurityRecords
    ? queryDohRecord(`_dmarc.${domain}`, 'TXT', signal)
        .then((res) => ({ ok: true as const, res }))
        .catch((err) => {
          if (signal?.aborted) throw err;
          return { ok: false as const, err };
        })
    : Promise.resolve(null);

  const rdapPromise = options.includeRdap
    ? queryRdap(domain, signal)
        .then((data) => ({ ok: true as const, data }))
        .catch((err) => {
          if (signal?.aborted) throw err;
          return {
            ok: false as const,
            error:
              err instanceof Error
                ? err.message
                : 'RDAP unavailable (registry may restrict browser access)',
          };
        })
    : Promise.resolve(null);

  const [dnsSettled, dmarcSettled, rdapSettled] = await Promise.all([
    Promise.all(dnsPromises),
    dmarcPromise,
    rdapPromise,
  ]);

  let dnsSuccessCount = 0;
  let sawNxdomain = false;

  for (const item of dnsSettled) {
    if (item.ok) {
      dnsSuccessCount++;
      if (item.type !== 'PTR') {
        result.dnsRecords[item.type] = item.res.records;
      }
      result.dnsSource = item.res.source;
      if (typeof result.dnsStatus === 'undefined' || item.type === 'A') {
        result.dnsStatus = item.res.status;
      }
      if (item.res.status === 3 && item.type === 'A') {
        sawNxdomain = true;
      }
    } else {
      result.warnings.push(`${item.type} query failed`);
    }
  }

  if (dmarcSettled && dmarcSettled.ok) {
    result.dnsRecords.DMARC = dmarcSettled.res.records;
  }

  result.spfSummary = summarizeSpf(result.dnsRecords.TXT);
  result.dmarcSummary = summarizeDmarc(result.dnsRecords.DMARC);

  if (rdapSettled) {
    if (rdapSettled.ok) {
      result.rdap = rdapSettled.data;
    } else {
      result.rdapError = rdapSettled.error;
      result.warnings.push('WHOIS/RDAP unavailable via browser');
    }
  }

  const firstIpv4 = result.dnsRecords.A[0]?.data;
  if (options.includeIpGeo && firstIpv4 && isPublicIpv4(firstIpv4)) {
    try {
      result.ipInfo = await queryIpInfo(firstIpv4, signal);
    } catch (err) {
      if (signal?.aborted) throw err;
      result.ipError = err instanceof Error ? err.message : 'IP details unavailable';
    }
  }

  const totalDnsRecords = Object.values(result.dnsRecords).reduce(
    (sum, list) => sum + (list?.length ?? 0),
    0
  );

  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  if (dnsSuccessCount === 0 && !result.rdap) {
    result.status = 'error';
    result.errorMessage = 'Both DNS and RDAP lookups failed. Check connectivity or domain.';
  } else if (sawNxdomain && totalDnsRecords === 0 && !result.rdap) {
    result.status = 'nxdomain';
    result.errorMessage = 'Domain does not exist (NXDOMAIN)';
  } else if (result.rdapError && options.includeRdap && totalDnsRecords > 0) {
    result.status = 'partial';
  } else if (totalDnsRecords === 0 && result.rdap) {
    result.status = 'partial';
  } else if (dnsSuccessCount < dnsTypes.length) {
    result.status = 'partial';
  } else if (sawNxdomain && totalDnsRecords === 0) {
    result.status = 'nxdomain';
  } else {
    result.status = 'resolved';
  }

  result.durationMs = Math.round(performance.now() - startedAt);
  return result;
}

export async function lookupSingleTarget(
  target: ParsedTarget,
  options: LookupOptions,
  signal?: AbortSignal
): Promise<DomainResult> {
  if (target.targetType === 'ip') {
    return lookupSingleIp(target.domain, target.original, options, signal);
  }
  return lookupSingleDomain(target.domain, target.original, options, signal);
}

export async function runBatchLookup(
  targets: ParsedTarget[],
  options: LookupOptions,
  callbacks: {
    onProgress: (result: DomainResult, completed: number, total: number) => void;
    signal: AbortSignal;
  }
): Promise<void> {
  const total = targets.length;
  let nextIndex = 0;
  let completed = 0;

  const worker = async () => {
    while (nextIndex < total && !callbacks.signal.aborted) {
      const currentIdx = nextIndex++;
      const target = targets[currentIdx];
      if (!target) continue;

      try {
        const res = await lookupSingleTarget(target, options, callbacks.signal);
        completed++;
        callbacks.onProgress(res, completed, total);
      } catch (err) {
        if (callbacks.signal.aborted) return;
        completed++;
        callbacks.onProgress(
          {
            domain: target.domain,
            originalInput: target.original,
            targetType: target.targetType,
            status: 'error',
            checkedAt: new Date().toISOString(),
            dnsRecords: emptyDnsRecords(),
            errorMessage: err instanceof Error ? err.message : 'Unexpected lookup error',
            warnings: [],
          },
          completed,
          total
        );
      }
    }
  };

  const workers = Array.from({ length: Math.min(options.concurrency, total) }, () => worker());
  await Promise.all(workers);
}

export const EPP_STATUS_DESCRIPTIONS: Record<string, string> = {
  clienttransferprohibited: 'Registrar locked against unauthorized transfer',
  clientdeleteprohibited: 'Registrar locked against deletion',
  clientupdateprohibited: 'Registrar locked against record changes',
  clienthold: 'Suspended by registrar — will not resolve in DNS',
  clientrenewprohibited: 'Registrar prevented automatic renewal',
  servertransferprohibited: 'Registry locked against transfer',
  serverdeleteprohibited: 'Registry locked against deletion',
  serverupdateprohibited: 'Registry locked against updates',
  serverhold: 'Suspended by registry — often legal/abuse action',
  active: 'Active and operational',
  ok: 'Standard status with no restrictions or holds',
  pendingtransfer: 'Domain transfer currently in progress',
  pendingdelete: 'Scheduled for permanent deletion',
  redemptionperiod: 'Expired — inside grace recovery window',
  inactive: 'Delegation inactive (no authoritative nameservers)',
};

export function describeEppStatus(code: string): string {
  const normalized = code.toLowerCase().replace(/[^a-z]/g, '');
  return EPP_STATUS_DESCRIPTIONS[normalized] ?? 'Standard registry status code';
}

export function formatIsoDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr.slice(0, 10);
  return d.toISOString().slice(0, 10);
}

export function formatIsoDateTimeUtc(dateStr?: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return `${d.toISOString().replace('T', ' ').slice(0, 19)} UTC`;
}

export function daysUntilDate(dateStr?: string): number | null {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  const diff = d.getTime() - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

export function getStatusLabel(status: DomainResult['status']): string {
  switch (status) {
    case 'queued':
      return 'Queued';
    case 'scanning':
      return 'Looking up';
    case 'resolved':
      return 'Resolved';
    case 'partial':
      return 'Partial';
    case 'nxdomain':
      return 'NXDOMAIN';
    case 'error':
      return 'Error';
  }
}
