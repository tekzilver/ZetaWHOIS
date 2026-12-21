import type { InvalidInputEntry, ParseSummary, ParsedTarget } from '../types/domain';

export const MAX_BATCH_SIZE = 500;

const BLOCKED_SUFFIXES = ['.localhost', '.local', '.internal', '.invalid', '.test', '.home.arpa'];

const IPV4_REGEX = /^(\d{1,3}\.){3}\d{1,3}$/;
const DOMAIN_LABEL_REGEX = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;

/**
 * Validates strict IPv4 dotted-quad format with octets 0..255.
 */
export function isValidIpv4(input: string): boolean {
  if (!IPV4_REGEX.test(input)) return false;
  const parts = input.split('.').map(Number);
  return parts.length === 4 && parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255);
}

/**
 * Validates IPv6 literal format using standard URL parsing in the browser.
 */
export function isValidIpv6(input: string): boolean {
  const cleaned = input.replace(/^\[|\]$/g, '');
  if (!cleaned.includes(':') || /[^0-9a-fA-F:]/.test(cleaned)) return false;
  try {
    const u = new URL(`http://[${cleaned}]/`);
    return Boolean(u.hostname);
  } catch {
    return false;
  }
}

export function normalizeIpv6(input: string): string {
  const cleaned = input.replace(/^\[|\]$/g, '');
  try {
    const u = new URL(`http://[${cleaned}]/`);
    return u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  } catch {
    return cleaned.toLowerCase();
  }
}

/**
 * Normalizes defanged indicators (common in cybersecurity & law enforcement reports),
 * URLs, email addresses, raw domains, and IPv4/IPv6 addresses.
 */
function normalizeRawToken(token: string): string {
  let s = token.trim();
  // Strip wrapping quotes, angle brackets, trailing punctuation
  s = s.replace(/^["'`<(\[]+|[>"'`)\],;:.]+$/g, '');
  if (!s) return '';

  // Handle defanged schemes and dots
  s = s.replace(/^hxxps?:\/\//i, 'https://');
  s = s.replace(/^fxp:\/\//i, 'ftp://');
  s = s.replace(/\[\.\]/g, '.');
  s = s.replace(/\(\.\)/g, '.');
  s = s.replace(/\{\.\}/g, '.');
  s = s.replace(/\[dot\]/gi, '.');
  s = s.replace(/\[:\]/g, ':');

  // If email address, keep only domain part
  if (s.includes('@') && !s.includes('://')) {
    const parts = s.split('@');
    s = parts[parts.length - 1] ?? '';
  }

  // Strip protocol / path / query / fragment / port via URL parser
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(s)) {
    try {
      const parsed = new URL(s);
      s = parsed.hostname;
    } catch {
      return '';
    }
  } else {
    const cutIdx = s.search(/[/?#]/);
    if (cutIdx !== -1) {
      s = s.slice(0, cutIdx);
    }
    // Strip port suffix for non-IPv6 inputs
    if (s.includes(':') && !s.includes('::') && s.split(':').length === 2) {
      s = s.split(':')[0] ?? s;
    }
  }

  // Remove wildcard prefix (e.g., *.example.com)
  s = s.replace(/^\*\./, '');

  // Strip trailing dots and brackets around IPv6
  s = s.replace(/\.+$/, '').trim();
  if (s.startsWith('[') && s.endsWith(']')) {
    s = s.slice(1, -1);
  }

  // Check if IPv4 or IPv6 before lowercasing IDN logic
  if (isValidIpv4(s)) {
    return s;
  }
  if (isValidIpv6(s)) {
    return normalizeIpv6(s);
  }

  s = s.toLowerCase();

  // Convert Unicode IDNs to ASCII punycode using URL API
  if (/[^\x00-\x7f]/.test(s)) {
    try {
      const idnUrl = new URL(`https://${s}`);
      s = idnUrl.hostname.toLowerCase();
    } catch {
      return '';
    }
  }

  return s;
}

export function validateDomain(domain: string): { valid: boolean; reason?: string } {
  if (!domain) {
    return { valid: false, reason: 'Empty value' };
  }
  if (domain.length > 253) {
    return { valid: false, reason: 'Exceeds 253 character limit' };
  }
  if (domain === 'localhost' || BLOCKED_SUFFIXES.some((suffix) => domain.endsWith(suffix))) {
    return { valid: false, reason: 'Local or reserved hostname' };
  }
  if (isValidIpv4(domain) || isValidIpv6(domain)) {
    return { valid: false, reason: 'IP address (not a domain name)' };
  }
  if (!domain.includes('.')) {
    return { valid: false, reason: 'Missing top-level domain' };
  }

  const labels = domain.split('.');
  for (const label of labels) {
    if (!label || !DOMAIN_LABEL_REGEX.test(label)) {
      return { valid: false, reason: 'Contains invalid domain characters' };
    }
  }

  const tld = labels[labels.length - 1];
  if (!tld || tld.length < 2 || /^\d+$/.test(tld)) {
    return { valid: false, reason: 'Invalid top-level domain' };
  }

  return { valid: true };
}

export function parseDomainInput(rawText: string): ParseSummary {
  const tokens = rawText
    .split(/[\r\n,;\t ]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const valid: ParsedTarget[] = [];
  const duplicates: string[] = [];
  const invalid: InvalidInputEntry[] = [];
  let domainCount = 0;
  let ipCount = 0;

  for (const token of tokens) {
    if (token.startsWith('#') || token.startsWith('//')) {
      continue;
    }

    const normalized = normalizeRawToken(token);
    if (!normalized) {
      invalid.push({ raw: token.slice(0, 80), reason: 'Unrecognized format' });
      continue;
    }

    const isIp = isValidIpv4(normalized) || isValidIpv6(normalized);

    if (!isIp) {
      const check = validateDomain(normalized);
      if (!check.valid) {
        invalid.push({ raw: token.slice(0, 80), reason: check.reason ?? 'Invalid target' });
        continue;
      }
    }

    if (seen.has(normalized)) {
      duplicates.push(normalized);
      continue;
    }

    seen.add(normalized);
    valid.push({
      domain: normalized,
      original: token,
      targetType: isIp ? 'ip' : 'domain',
    });
    if (isIp) ipCount++;
    else domainCount++;
  }

  let truncatedCount = 0;
  if (valid.length > MAX_BATCH_SIZE) {
    truncatedCount = valid.length - MAX_BATCH_SIZE;
    valid.length = MAX_BATCH_SIZE;
    domainCount = valid.filter((v) => v.targetType === 'domain').length;
    ipCount = valid.filter((v) => v.targetType === 'ip').length;
  }

  return { valid, domainCount, ipCount, duplicates, invalid, truncatedCount };
}

/**
 * Classifies private, loopback, link-local, multicast, or documentation IP ranges
 * so we never send internal addresses to external lookup services.
 */
export function classifyReservedIp(ip: string): string | null {
  if (isValidIpv4(ip)) {
    const [a, b, c] = ip.split('.').map(Number);
    if (a === 0) return 'Unspecified / Current Network (RFC 1122)';
    if (a === 10) return 'Private Network (RFC 1918)';
    if (a === 127) return 'Loopback Address (RFC 1122)';
    if (a === 100 && b >= 64 && b <= 127) return 'Carrier-Grade NAT (RFC 6598)';
    if (a === 169 && b === 254) return 'Link-Local Address (RFC 3927)';
    if (a === 172 && b >= 16 && b <= 31) return 'Private Network (RFC 1918)';
    if (a === 192 && b === 168) return 'Private Network (RFC 1918)';
    if (a === 192 && b === 0 && c === 2) return 'Documentation Range TEST-NET-1 (RFC 5737)';
    if (a === 198 && b === 51 && c === 100) return 'Documentation Range TEST-NET-2 (RFC 5737)';
    if (a === 203 && b === 0 && c === 113) return 'Documentation Range TEST-NET-3 (RFC 5737)';
    if (a >= 224 && a <= 239) return 'Multicast Range (RFC 5771)';
    if (a >= 240) return 'Reserved for Future Use';
    return null;
  }

  if (isValidIpv6(ip)) {
    const norm = normalizeIpv6(ip);
    if (norm === '::1') return 'IPv6 Loopback Address';
    if (norm === '::') return 'IPv6 Unspecified Address';
    if (norm.startsWith('fe8') || norm.startsWith('fe9') || norm.startsWith('fea') || norm.startsWith('feb')) {
      return 'IPv6 Link-Local Address';
    }
    if (norm.startsWith('fc') || norm.startsWith('fd')) {
      return 'IPv6 Unique Local / Private Address (RFC 4193)';
    }
    if (norm.startsWith('2001:db8:')) return 'IPv6 Documentation Range (RFC 3849)';
    if (norm.startsWith('ff')) return 'IPv6 Multicast Address';
    return null;
  }

  return 'Invalid IP Address';
}

export function isPublicIpv4(ip: string): boolean {
  return isValidIpv4(ip) && classifyReservedIp(ip) === null;
}

export function isPublicIp(ip: string): boolean {
  return (isValidIpv4(ip) || isValidIpv6(ip)) && classifyReservedIp(ip) === null;
}

/**
 * Expands an IPv6 address into 32 hex nibbles for building .ip6.arpa reverse DNS queries.
 */
function expandIpv6Hex(ip: string): string | null {
  const clean = ip.replace(/^\[|\]$/g, '').toLowerCase();
  const halves = clean.split('::');
  if (halves.length > 2) return null;

  const left = halves[0] ? halves[0].split(':').filter(Boolean) : [];
  const right = halves[1] ? halves[1].split(':').filter(Boolean) : [];
  const missing = 8 - (left.length + right.length);
  if (missing < 0) return null;

  const groups =
    halves.length === 2
      ? [...left, ...Array.from({ length: missing }, () => '0'), ...right]
      : left;

  if (groups.length !== 8) return null;
  return groups.map((g) => g.padStart(4, '0')).join('');
}

export function ipToPtrName(ip: string): string | null {
  if (isValidIpv4(ip)) {
    return `${ip.split('.').reverse().join('.')}.in-addr.arpa`;
  }
  if (isValidIpv6(ip)) {
    const hex = expandIpv6Hex(ip);
    if (!hex) return null;
    return `${hex.split('').reverse().join('.')}.ip6.arpa`;
  }
  return null;
}

/**
 * Builds strictly validated HTTPS external research links for a domain.
 */
export function getSafeExternalLinks(domain: string) {
  const check = validateDomain(domain);
  if (!check.valid) return [];
  const encoded = encodeURIComponent(domain);
  return [
    {
      label: 'ICANN Lookup',
      href: `https://lookup.icann.org/en/lookup?name=${encoded}`,
    },
    {
      label: 'VirusTotal',
      href: `https://www.virustotal.com/gui/domain/${encoded}`,
    },
    {
      label: 'urlscan.io',
      href: `https://urlscan.io/search/#domain%3A${encoded}`,
    },
    {
      label: 'crt.sh Certs',
      href: `https://crt.sh/?q=${encoded}`,
    },
  ];
}

/**
 * Builds validated external links for historical DNS, IP, and website hosting history.
 */
export function getDomainHistoryLinks(domain: string) {
  const check = validateDomain(domain);
  if (!check.valid) return [];
  const encoded = encodeURIComponent(domain);
  return [
    {
      label: 'ViewDNS IP History',
      href: `https://viewdns.info/iphistory/?domain=${encoded}`,
      desc: 'Historical A-record & hosting IP changes',
    },
    {
      label: 'SecurityTrails History',
      href: `https://securitytrails.com/domain/${encoded}/history/a`,
      desc: 'Historical DNS & provider timeline',
    },
    {
      label: 'Wayback Machine',
      href: `https://web.archive.org/web/*/${encoded}`,
      desc: 'Archived webpage snapshots over time',
    },
    {
      label: 'crt.sh Certificate Log',
      href: `https://crt.sh/?q=${encoded}`,
      desc: 'TLS certificates & subdomain history',
    },
  ];
}

/**
 * Builds strictly validated HTTPS external investigation links for an IP address.
 */
export function getSafeExternalIpLinks(ip: string) {
  if (!isValidIpv4(ip) && !isValidIpv6(ip)) return [];
  const encoded = encodeURIComponent(ip);
  return [
    {
      label: 'ARIN / RDAP',
      href: `https://rdap.org/ip/${encoded}`,
    },
    {
      label: 'AbuseIPDB',
      href: `https://www.abuseipdb.com/check/${encoded}`,
    },
    {
      label: 'VirusTotal IP',
      href: `https://www.virustotal.com/gui/ip-address/${encoded}`,
    },
    {
      label: 'Shodan',
      href: `https://www.shodan.io/host/${encoded}`,
    },
  ];
}

export interface ReversePivot {
  label: string;
  target: string;
  kind: 'IP' | 'NS' | 'Email' | 'Domain';
  href: string;
}

/**
 * Safely converts an SOA record's RNAME field (e.g. "hostmaster.example.com.")
 * into a standard email address ("hostmaster@example.com") for pivot lookups.
 */
export function extractSoaEmail(soaData?: string): string | null {
  if (!soaData) return null;
  const parts = soaData.trim().split(/\s+/);
  if (parts.length < 2) return null;
  const rname = (parts[1] ?? '').replace(/\.$/, '');
  if (!rname || !rname.includes('.')) return null;

  // Find first unescaped dot separating local-part and domain
  let splitIdx = -1;
  for (let i = 0; i < rname.length; i++) {
    if (rname[i] === '.' && rname[i - 1] !== '\\') {
      splitIdx = i;
      break;
    }
  }
  if (splitIdx <= 0 || splitIdx >= rname.length - 1) return null;

  const local = rname.slice(0, splitIdx).replace(/\\\./g, '.');
  const domain = rname.slice(splitIdx + 1);
  if (!validateDomain(domain.toLowerCase()).valid) return null;
  const email = `${local}@${domain}`.toLowerCase();
  if (email.length > 160 || /[\s<>"]/.test(email)) return null;
  return email;
}

/**
 * Generates validated HTTPS reverse-lookup pivot links for domains using
 * their resolved IP, nameserver, SOA email, and registrar abuse email.
 */
export function getDomainReversePivots(input: {
  domain: string;
  primaryIp?: string;
  nameservers: string[];
  soaEmail?: string | null;
  abuseEmail?: string;
}): ReversePivot[] {
  const pivots: ReversePivot[] = [];

  if (input.primaryIp && isPublicIp(input.primaryIp)) {
    const encIp = encodeURIComponent(input.primaryIp);
    pivots.push(
      {
        label: 'Reverse IP (ViewDNS)',
        target: input.primaryIp,
        kind: 'IP',
        href: `https://viewdns.info/reverseip/?host=${encIp}&t=1`,
      },
      {
        label: 'Shodan Host',
        target: input.primaryIp,
        kind: 'IP',
        href: `https://www.shodan.io/host/${encIp}`,
      }
    );
  }

  const firstNs = input.nameservers[0];
  if (firstNs && validateDomain(firstNs).valid) {
    const encNs = encodeURIComponent(firstNs);
    pivots.push(
      {
        label: 'Reverse NS (ViewDNS)',
        target: firstNs,
        kind: 'NS',
        href: `https://viewdns.info/reversens/?ns=${encNs}`,
      },
      {
        label: 'SecurityTrails NS',
        target: firstNs,
        kind: 'NS',
        href: `https://securitytrails.com/list/ns/${encNs}`,
      }
    );
  }

  const uniqueEmails = Array.from(
    new Set(
      [input.soaEmail, input.abuseEmail]
        .filter((e): e is string => Boolean(e && e.includes('@') && e.length <= 160))
        .map((e) => e.trim().toLowerCase())
    )
  );
  for (const email of uniqueEmails) {
    pivots.push({
      label: 'Reverse WHOIS (ViewDNS)',
      target: email,
      kind: 'Email',
      href: `https://viewdns.info/reversewhois/?q=${encodeURIComponent(email)}`,
    });
  }

  if (validateDomain(input.domain).valid) {
    pivots.push({
      label: 'DomainTools WHOIS',
      target: input.domain,
      kind: 'Domain',
      href: `https://whois.domaintools.com/${encodeURIComponent(input.domain)}`,
    });
  }

  return pivots;
}

/**
 * Generates validated HTTPS reverse-lookup pivot links for IP addresses.
 */
export function getIpReversePivots(input: {
  ip: string;
  abuseEmail?: string;
}): ReversePivot[] {
  const pivots: ReversePivot[] = [];
  if (!isPublicIp(input.ip)) return pivots;
  const encIp = encodeURIComponent(input.ip);
  pivots.push(
    {
      label: 'Reverse IP (ViewDNS)',
      target: input.ip,
      kind: 'IP',
      href: `https://viewdns.info/reverseip/?host=${encIp}&t=1`,
    },
    {
      label: 'SecurityTrails IP',
      target: input.ip,
      kind: 'IP',
      href: `https://securitytrails.com/list/ip/${encIp}`,
    },
    {
      label: 'Censys Host',
      target: input.ip,
      kind: 'IP',
      href: `https://search.censys.io/hosts/${encIp}`,
    }
  );
  if (input.abuseEmail && input.abuseEmail.includes('@')) {
    pivots.push({
      label: 'Reverse WHOIS (ViewDNS)',
      target: input.abuseEmail,
      kind: 'Email',
      href: `https://viewdns.info/reversewhois/?q=${encodeURIComponent(input.abuseEmail)}`,
    });
  }
  return pivots;
}

export const SAMPLE_TARGETS = [
  'icann.org',
  'cloudflare.com',
  'iana.org',
  'nist.gov',
  '1.1.1.1',
  '8.8.8.8',
];
