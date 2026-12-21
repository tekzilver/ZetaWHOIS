import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';

interface GlossaryItem {
  term: string;
  category: 'Core' | 'DNS' | 'Registration' | 'Network & Security';
  definition: string;
  importance: string;
}

const GLOSSARY: GlossaryItem[] = [
  {
    term: 'Domain Name',
    category: 'Core',
    definition:
      'The human-readable address of a website or service on the internet (for example, icann.org or cloudflare.com). It translates into a numeric IP address behind the scenes.',
    importance:
      'Domains are the primary starting point in investigations because they are tied to registration records, mail infrastructure, and hosting servers.',
  },
  {
    term: 'Host',
    category: 'Core',
    definition:
      'Any computer, server, or virtual machine connected to a network that serves websites, email, files, or APIs to users.',
    importance:
      'Identifying the active host helps investigators locate the physical or cloud machine actually delivering content or running a service.',
  },
  {
    term: 'Hosting Provider',
    category: 'Core',
    definition:
      'A company that owns or leases servers, power, cooling, and internet bandwidth in data centers and rents server space to customers to keep websites and apps online.',
    importance:
      'When pursuing abuse takedowns or lawful data requests, the hosting provider (not necessarily the registrar) usually holds server logs and customer billing details.',
  },
  {
    term: 'DNS (Domain Name System)',
    category: 'DNS',
    definition:
      'The internet’s distributed phonebook. When you visit a domain name, DNS servers translate that name into the numeric IP address needed to reach the right server.',
    importance:
      'DNS records reveal where a site is hosted, where its emails are routed, which security controls are enabled, and which third-party services verify ownership.',
  },
  {
    term: 'A Record',
    category: 'DNS',
    definition:
      'An "Address" record that maps a domain name (or subdomain) directly to a 32-bit IPv4 address such as 93.184.216.34.',
    importance:
      'Shows the primary IPv4 server currently hosting the website. Multiple A records often indicate load balancing or a CDN.',
  },
  {
    term: 'AAAA Record',
    category: 'DNS',
    definition:
      'The IPv6 equivalent of an A record. It maps a domain name to a 128-bit IPv6 address (for example, 2606:2800:220:1:248:1893:25c8:1946).',
    importance:
      'Modern networks increasingly serve traffic over IPv6; checking AAAA ensures you do not miss alternate hosting endpoints.',
  },
  {
    term: 'CNAME Record',
    category: 'DNS',
    definition:
      'A Canonical Name record that acts as an alias, pointing one hostname to another domain name rather than directly to an IP address.',
    importance:
      'Frequently exposes underlying cloud platforms (like AWS, Azure, Shopify, or CDNs) powering a domain.',
  },
  {
    term: 'MX Record',
    category: 'DNS',
    definition:
      'Mail Exchange records identify the mail servers responsible for accepting email sent to a domain, along with a numeric priority (lower numbers are tried first).',
    importance:
      'Crucial for phishing and business-email-compromise investigations to see whether mail flows through corporate providers or custom servers.',
  },
  {
    term: 'Nameserver (NS Record)',
    category: 'DNS',
    definition:
      'The authoritative DNS servers that store and answer questions about all DNS records for a domain.',
    importance:
      'Shows who manages the domain’s DNS zone (e.g., Cloudflare, registrar DNS, or custom self-hosted servers). Shared nameservers can link related domains.',
  },
  {
    term: 'TXT Record',
    category: 'DNS',
    definition:
      'Free-form text entries attached to a domain, widely used for email authentication (SPF/DMARC) and proving domain ownership to third-party services.',
    importance:
      'May reveal linked SaaS tools, mail senders, or verification identifiers used by the domain operator.',
  },
  {
    term: 'SPF (Sender Policy Framework)',
    category: 'Network & Security',
    definition:
      'A TXT record starting with v=spf1 that lists which mail servers or IP ranges are authorized to send email on behalf of a domain.',
    importance:
      'Helps assess spoofing risk. Policies ending in "-all" (strict) reject unauthorized senders, whereas "~all" (softfail) only flags them.',
  },
  {
    term: 'DMARC',
    category: 'Network & Security',
    definition:
      'A policy record published at _dmarc.<domain> instructing receiving mail servers how to handle emails that fail SPF/DKIM checks (none, quarantine, or reject).',
    importance:
      'Domains without DMARC or with "p=none" are much easier for attackers to impersonate in phishing campaigns.',
  },
  {
    term: 'SOA Record',
    category: 'DNS',
    definition:
      'Start of Authority record containing administrative zone details: the primary nameserver, zone contact email, serial number (often formatted YYYYMMDDnn), and refresh timers.',
    importance:
      'The serial number and administrator address can indicate when DNS records were last updated.',
  },
  {
    term: 'CAA Record',
    category: 'Network & Security',
    definition:
      'Certificate Authority Authorization record specifying which Certificate Authorities are allowed to issue SSL/TLS HTTPS certificates for the domain.',
    importance:
      'Demonstrates certificate governance and helps prevent unauthorized HTTPS certificate issuance.',
  },
  {
    term: 'DNSSEC & DS Record',
    category: 'Network & Security',
    definition:
      'Domain Name System Security Extensions cryptographically sign DNS responses so resolvers can verify records were not tampered with in transit. DS records link the signature chain.',
    importance:
      'Protects against DNS spoofing and cache-poisoning attacks.',
  },
  {
    term: 'TTL (Time to Live)',
    category: 'DNS',
    definition:
      'The number of seconds a DNS record may be cached by resolvers before they must check the authoritative server again.',
    importance:
      'Very low TTLs (e.g., 60s) allow operators to rapidly switch servers or hide infrastructure (sometimes seen in fast-flux networks).',
  },
  {
    term: 'PTR Record (Reverse DNS)',
    category: 'DNS',
    definition:
      'Maps an IP address back to a hostname (the opposite of an A/AAAA record). Stored in special .in-addr.arpa or .ip6.arpa zones.',
    importance:
      'Often reveals the true server hostname, ISP naming convention, or hosting provider behind an IP address.',
  },
  {
    term: 'WHOIS & RDAP',
    category: 'Registration',
    definition:
      'WHOIS is the legacy text protocol for looking up who registered a domain or IP range. RDAP (Registration Data Access Protocol) is its modern, structured HTTPS replacement standardized by ICANN and RIRs.',
    importance:
      'Provides authoritative creation dates, expiration dates, registrar details, abuse emails, EPP status codes, and RIR network allocations.',
  },
  {
    term: 'Domain Registrar',
    category: 'Registration',
    definition:
      'An ICANN-accredited company (such as Namecheap, GoDaddy, or Cloudflare Registrar) that sells and manages domain registrations on behalf of customers.',
    importance:
      'For domain takedowns, fraud complaints, or legal preservation notices involving a domain name, contact the registrar’s listed abuse desk.',
  },
  {
    term: 'Registry & RIR',
    category: 'Registration',
    definition:
      'A Domain Registry operates an entire top-level domain (e.g., Verisign runs .com). A Regional Internet Registry (ARIN, RIPE NCC, APNIC, LACNIC, AFRINIC) allocates IP address blocks globally.',
    importance:
      'Authoritative source of record for verifying registration history, domain locks, and IP block ownership.',
  },
  {
    term: 'EPP Status Codes',
    category: 'Registration',
    definition:
      'Standardized registry flags (like clientTransferProhibited or serverHold) showing whether a domain is active, locked, pending deletion, or suspended.',
    importance:
      'Codes such as serverHold or clientHold indicate the domain has already been suspended by the registry or registrar.',
  },
  {
    term: 'IP Address (IPv4 / IPv6)',
    category: 'Network & Security',
    definition:
      'A unique numeric label assigned to every device or server on a network. IPv4 uses four numbers (e.g., 1.1.1.1); IPv6 uses hexadecimal groups (e.g., 2606:4700:4700::1111).',
    importance:
      'Connects digital activity back to a specific network allocation, ISP, or hosting provider.',
  },
  {
    term: 'ASN (Autonomous System Number)',
    category: 'Network & Security',
    definition:
      'A unique identifier assigned to a large network operator (ISP, cloud host, CDN, university, or enterprise) that routes blocks of IP addresses on the internet.',
    importance:
      'Quickly reveals which organization controls the underlying network routing (for example, AS13335 for Cloudflare or AS15169 for Google).',
  },
  {
    term: 'Hosting History / Passive DNS',
    category: 'Network & Security',
    definition:
      'Historical archives recording which IP addresses, nameservers, and hosting providers a domain pointed to weeks, months, or years ago.',
    importance:
      'Reveals infrastructure migrations, origin servers previously exposed before adding a CDN, and historical patterns across investigations.',
  },
];

interface HostingType {
  name: string;
  overview: string;
  bestFor: string;
  investigationNote: string;
}

const HOSTING_TYPES: HostingType[] = [
  {
    name: 'Shared Hosting',
    overview:
      'Dozens to hundreds of unrelated customer websites share a single physical server, operating system, CPU, memory, and often the same public IPv4 address.',
    bestFor: 'Small business websites, personal blogs, and low-traffic static sites.',
    investigationNote:
      'Because many innocent sites share one IP address, blocking or attributing an IP solely to one suspect domain can cause collateral impact.',
  },
  {
    name: 'VPS (Virtual Private Server)',
    overview:
      'One powerful physical server is split into isolated virtual machines using virtualization software. Each VPS receives its own OS, guaranteed RAM/CPU slice, root access, and usually a dedicated IP.',
    bestFor: 'Growing websites, custom web apps, mail servers, and security labs.',
    investigationNote:
      'Commonly used for both legitimate apps and self-managed infrastructure. Providers typically know which customer leased a specific IP at a given timestamp.',
  },
  {
    name: 'Dedicated Server',
    overview:
      'A single customer leases an entire physical server inside a data center with exclusive access to its CPU, drives, network ports, and IP addresses.',
    bestFor: 'High-traffic enterprise applications, databases, and strict compliance workloads.',
    investigationNote:
      'All services observed on the IP generally belong to one customer organization (unless that customer resells hosting downstream).',
  },
  {
    name: 'Cloud Hosting',
    overview:
      'Websites and applications run across clustered virtual infrastructure (such as AWS, Google Cloud, Azure, or DigitalOcean) with elastic scaling, snapshots, and global regions.',
    bestFor: 'Modern scalable web platforms, SaaS applications, and distributed APIs.',
    investigationNote:
      'IP addresses can be recycled rapidly across customers — always preserve exact UTC timestamps when requesting records from cloud providers.',
  },
  {
    name: 'Linux Hosting',
    overview:
      'Servers running Linux distributions (Ubuntu, Debian, AlmaLinux, Rocky Linux). Supports PHP, Python, Node.js, Apache, Nginx, MySQL/PostgreSQL, and standard SSH administration.',
    bestFor: 'The vast majority of modern websites, WordPress, open-source apps, and APIs.',
    investigationNote:
      'Dominates global web hosting due to stability, security tooling, and lower licensing cost.',
  },
  {
    name: 'Windows Hosting',
    overview:
      'Servers running Windows Server with IIS (Internet Information Services). Typically chosen when applications rely on ASP.NET, .NET Framework, or Microsoft SQL Server.',
    bestFor: 'Enterprise Microsoft ecosystems and legacy .NET corporate portals.',
    investigationNote:
      'Less common on consumer hosting plans; often identifies corporate or specialized line-of-business applications.',
  },
  {
    name: 'Reseller & Managed Hosting',
    overview:
      'Resellers purchase bulk hosting capacity and rebrand it to end clients. Managed hosts handle OS patching, backups, security hardening, and server administration automatically.',
    bestFor: 'Agencies managing multiple client sites or teams without dedicated sysadmins.',
    investigationNote:
      'IP WHOIS may point to the upstream data center or reseller rather than the final website operator, requiring follow-up escalation.',
  },
  {
    name: 'Colocation Hosting',
    overview:
      'An organization owns its physical server hardware outright and rents rack space, redundant power, cooling, and network connectivity inside a commercial data center.',
    bestFor: 'Enterprises, ISPs, financial institutions, and organizations needing hardware control.',
    investigationNote:
      'The data center provides facility/power/cross-connect details, while the tenant controls the servers and operating systems inside the rack.',
  },
  {
    name: 'Offshore / Bulletproof Hosting',
    overview:
      'Hosting services operating in jurisdictions with lenient takedown enforcement or advertising tolerance for abuse complaints and slow response times.',
    bestFor: 'Frequently marketed for anonymity or high-risk content; often abused in cybercrime.',
    investigationNote:
      'Investigators often see repeated ASN/upstream relationships and rapid IP rotation; cross-reference AbuseIPDB, Shodan, and historical DNS.',
  },
];

export const UserGuideView: React.FC = () => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | GlossaryItem['category']>('All');

  const filteredGlossary = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GLOSSARY.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.term.toLowerCase().includes(q) ||
        item.definition.toLowerCase().includes(q) ||
        item.importance.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <section className="max-w-5xl mx-auto space-y-12 animate-panel-settle">
      {/* Intro */}
      <header className="pb-6 border-b border-slate-200 dark:border-slate-800">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
          User Guide &amp; Key Terminology
        </h1>
        <p className="mt-2 text-sm sm:text-[15px] text-slate-600 dark:text-slate-400 max-w-3xl leading-relaxed">
          Practical instructions for running ZetaWHOIS domain and IP lookups, followed by plain-language definitions of DNS records, registration terms, and web hosting types used in IT, cybersecurity, and law enforcement investigations.
        </p>
      </header>

      {/* Section 1: How to Use ZetaWHOIS */}
      <div className="space-y-5">
        <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          01. How to Use ZetaWHOIS
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-6 text-sm leading-relaxed">
          <div>
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">
              1. Enter Domains or IP Addresses
            </h3>
            <p className="mt-1 text-slate-600 dark:text-slate-400 text-[13.5px]">
              Paste any mix of domain names (<span className="font-mono text-xs">example.com</span>), IPv4/IPv6 addresses (<span className="font-mono text-xs">1.1.1.1</span>), full URLs, email addresses, or defanged indicators (<span className="font-mono text-xs">hxxps://site[.]com</span>). You can also drag and drop a <span className="font-mono text-xs">.txt</span> or <span className="font-mono text-xs">.csv</span> file directly into the input box. Duplicates are automatically removed.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">
              2. Choose Lookup Scope &amp; Speed
            </h3>
            <p className="mt-1 text-slate-600 dark:text-slate-400 text-[13.5px]">
              Toggle WHOIS/RDAP ownership queries, security records (DMARC, CAA, DNSSEC), and IP ASN/Geolocation enrichment. Use Gentle (2 parallel) for very large batches to avoid public resolver rate limits, or Standard/Fast for quick triage.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">
              3. Review Rows &amp; Expand Full Records
            </h3>
            <p className="mt-1 text-slate-600 dark:text-slate-400 text-[13.5px]">
              Each domain or IP appears in one neat, sortable row. Click any row to expand complete RDAP ownership details, abuse contacts, EPP status explanations, reverse DNS (PTR), full DNS record tables, lifecycle events, earlier local snapshots, and safe external investigation links.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">
              4. Export or Print Branded Reports
            </h3>
            <p className="mt-1 text-slate-600 dark:text-slate-400 text-[13.5px]">
              Use <strong>Export CSV</strong> or <strong>JSON</strong> for spreadsheets and case management systems, or open the <strong>Report</strong> tab to add a case reference, handling notice, analyst name, and notes before printing. Every printed report includes a UTC timestamp and SHA-256 integrity digest.
            </p>
          </div>
        </div>
        <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          <strong className="text-slate-800 dark:text-slate-200">Note on IP Privacy &amp; History:</strong> Private/internal IP ranges (like <span className="font-mono">192.168.x.x</span>, <span className="font-mono">10.x.x.x</span>, and <span className="font-mono">127.0.0.1</span>) are identified locally and never sent externally. Complete historical DNS/IP archives require commercial passive DNS databases, so ZetaWHOIS pairs live RDAP lifecycle events and your own browser’s earlier snapshots with direct links to external archive tools.
        </div>
      </div>

      {/* Section 2: Searchable Key Terms Glossary */}
      <div className="space-y-5 pt-6 border-t border-slate-200 dark:border-slate-800">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              02. Key Terms &amp; Definitions
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Understand what each field means and why it matters during an investigation.
            </p>
          </div>
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search terms (e.g. A Record, ASN)..."
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="inline-flex flex-wrap items-center gap-0.5 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
          {(['All', 'Core', 'DNS', 'Registration', 'Network & Security'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                category === cat
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
          {filteredGlossary.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
              No glossary terms match “{query}”.
            </p>
          ) : (
            filteredGlossary.map((item) => (
              <div key={item.term} className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-6">
                <div className="lg:col-span-3">
                  <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                    {item.term}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {item.category}
                  </p>
                </div>
                <div className="lg:col-span-5 text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">
                  {item.definition}
                </div>
                <div className="lg:col-span-4 text-[12.5px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Why it matters:{' '}
                  </span>
                  {item.importance}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Section 3: Types of Web Hosting */}
      <div className="space-y-5 pt-6 border-t border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            03. Types of Web Hosting Explained
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
            Understanding how a target server is hosted helps determine whether an IP address belongs to a single operator, a shared multi-tenant environment, or a cloud platform.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-7 pt-2">
          {HOSTING_TYPES.map((ht) => (
            <div
              key={ht.name}
              className="pb-5 border-b border-slate-200 dark:border-slate-800 flex flex-col"
            >
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {ht.name}
              </h3>
              <p className="mt-1.5 text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">
                {ht.overview}
              </p>
              <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                <strong className="text-slate-700 dark:text-slate-300">Typical use:</strong>{' '}
                {ht.bestFor}
              </p>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                <strong className="text-blue-700 dark:text-blue-400">Investigation tip:</strong>{' '}
                {ht.investigationNote}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Section 4: Cybersecurity Field Guide */}
      <div className="space-y-6 pt-6 border-t border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            04. Cybersecurity Field Guide: Leveraging ZetaWHOIS &amp; Handling Limits
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
            How analysts, SOC teams, and law enforcement investigators can get maximum value from ZetaWHOIS — and exactly where to turn when a case moves beyond public browser-accessible records.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-5 text-[13px]">
          <div>
            <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
              Rapid Phishing &amp; IOC Triage
            </h3>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Paste raw email alerts, defanged URLs (<span className="font-mono text-xs">hxxps://</span>, <span className="font-mono text-xs">[.]</span>), or mixed IP/domain lists straight from SIEM tickets. Sort by <strong>Dates</strong> to spot freshly registered domains (a strong phishing signal) and check <strong>SPF / DMARC / DNSSEC</strong> posture in seconds.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
              Spotting Shared Campaign Infrastructure
            </h3>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Inside a batch, use the Results filter bar to group domains sharing the same <strong>ASN, IPv4 address, nameserver, or registrar abuse email</strong>. Then expand any row and click its <strong>Reverse Lookup Pivots</strong> to check for related domains outside your list.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
              Fast Abuse Takedown &amp; Escalation
            </h3>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Identify both the <strong>domain registrar abuse desk</strong> (for domain suspension / <span className="font-mono text-xs">clientHold</span>) and the <strong>IP hosting provider abuse contact</strong> from RIR RDAP (for server/content takedowns). Use <strong>Copy</strong> to paste structured evidence straight into escalation tickets.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
              Preserving Case Briefings
            </h3>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Switch to the <strong>Report</strong> tab to attach a case number, classification notice (e.g., <span className="font-mono text-xs">TLP:AMBER</span> or <span className="font-mono text-xs">Law Enforcement Sensitive</span>), and investigator details. Every printout and JSON export carries a UTC timestamp and SHA-256 integrity hash.
            </p>
          </div>
        </div>

        {/* Clear Matrix: What ZetaWHOIS Cannot Do -> Best Options Available */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-4 w-56">What ZetaWHOIS Cannot Do</th>
                  <th className="py-3 px-4">Why</th>
                  <th className="py-3 px-4">Best Options Available</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-[12.5px]">
                <tr>
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100 align-top">
                    Global Reverse WHOIS (by name, email, or phone)
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400 align-top">
                    Public registries do not allow wildcard searching; GDPR redacts most personal contact fields.
                  </td>
                  <td className="py-3 px-4 text-slate-700 dark:text-slate-300 align-top">
                    Use the built-in <strong>ViewDNS Reverse WHOIS</strong> pivot (SOA/abuse emails), <strong>DomainTools Iris</strong>, or <strong>WhoisXML API</strong> for historical indexes.
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100 align-top">
                    All domains hosted on one shared IP or nameserver
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400 align-top">
                    Requires continuously crawling and indexing hundreds of millions of DNS zones worldwide.
                  </td>
                  <td className="py-3 px-4 text-slate-700 dark:text-slate-300 align-top">
                    Click <strong>Reverse IP / Reverse NS</strong> pivots (ViewDNS, SecurityTrails, Shodan, Censys) inside any expanded domain or IP row.
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100 align-top">
                    Multi-year passive DNS &amp; hosting history
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400 align-top">
                    Long-term historical DNS timelines require commercial storage and paid APIs.
                  </td>
                  <td className="py-3 px-4 text-slate-700 dark:text-slate-300 align-top">
                    Check <strong>RDAP Lifecycle Events</strong> and local snapshots in ZetaWHOIS, then pivot to <strong>SecurityTrails</strong>, <strong>ViewDNS IP History</strong>, <strong>Wayback Machine</strong>, and <strong>crt.sh</strong>.
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100 align-top">
                    Some country-code TLDs (.de, .eu, etc.) RDAP
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400 align-top">
                    A few registries omit browser CORS headers or still rely on Port 43 WHOIS only.
                  </td>
                  <td className="py-3 px-4 text-slate-700 dark:text-slate-300 align-top">
                    DNS records still resolve in ZetaWHOIS. Use the <strong>ICANN Lookup</strong> link or command-line <span className="font-mono text-xs">whois example.tld</span> / <span className="font-mono text-xs">dig</span>.
                  </td>
                </tr>
                <tr>
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100 align-top">
                    Active scanning &amp; legal subscriber identity
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400 align-top">
                    Browsers cannot run raw port scans, and private billing/account logs are not public.
                  </td>
                  <td className="py-3 px-4 text-slate-700 dark:text-slate-300 align-top">
                    Check <strong>Shodan / Censys / urlscan.io / VirusTotal</strong> for passive banners &amp; sandboxes; issue formal preservation/subpoena requests to the registrar or hosting provider for non-public logs.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
};
