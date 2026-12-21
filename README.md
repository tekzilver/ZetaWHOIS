# ZetaWHOIS

**Fast, private, browser-based batch WHOIS/RDAP and DNS reconnaissance workbench** — built for IT administrators, cybersecurity analysts, and law enforcement professionals.

**Powered by Tekzilver**

---

## What ZetaWHOIS Does

- **Batch Domain & IP Lookups:** Paste dozens or hundreds of domains, IPv4/IPv6 addresses, full URLs, email addresses, or defanged indicators (`hxxps://example[.]com`) — or drag and drop a `.txt` / `.csv` file. Duplicates are removed automatically.
- **Public WHOIS / RDAP:** Fetches authoritative registration data directly from ICANN/IANA domain RDAP servers and Regional Internet Registries (**ARIN, RIPE NCC, APNIC, LACNIC, AFRINIC**) for IP allocations, CIDR ranges, abuse contacts, and lifecycle events.
- **Full DNS Records:** Queries Cloudflare DNS-over-HTTPS (with automatic Google DoH fallback) for `A`, `AAAA`, `CNAME`, `MX`, `NS`, `TXT`, `SOA`, `CAA`, `DS`, `_dmarc` TXT, and reverse DNS (`PTR`).
- **One-Click Reverse Lookup Pivots:** Jump directly from any resolved IP, nameserver, SOA contact email, or abuse email to external reverse lookup indexes (ViewDNS, SecurityTrails, DomainTools, Shodan, Censys, AbuseIPDB, Wayback Machine, `crt.sh`).
- **Built-In Learning Guide:** Includes step-by-step instructions, a searchable glossary of DNS/WHOIS/networking terms, a guide to web hosting types, and a cybersecurity field guide covering workflows, limits, and recommended pivot tools.
- **Branded Printable Reports:** Generate clean print/PDF summaries or full forensic dossiers with optional case reference, analyst/agency attribution, handling notices (`TLP:CLEAR`, `TLP:GREEN`, `TLP:AMBER`, `Law Enforcement Sensitive`), UTC timestamps, and a client-computed **SHA-256 integrity digest**.
- **Safe Exports & Local History:** Export CSV (with spreadsheet formula-injection neutralization) or JSON. Recent lookup batches stay strictly inside your browser's `localStorage` and can be cleared in one click.

## Privacy & Security

- **Zero data collection:** No backend server, no accounts, no analytics, no cookies, and no API keys required.
- **Direct HTTPS queries:** Lookups go straight from your browser to public RDAP and DNS-over-HTTPS services with `no-referrer` and no credentials.
- **Private IP protection:** Non-public IP ranges (RFC 1918, loopback, link-local, CGNAT, documentation ranges) are classified locally and never sent externally.
- **Safe rendering:** All untrusted external WHOIS/RDAP/DNS strings render strictly as plain text.

## What ZetaWHOIS Cannot Do (and Alternatives)

Because ZetaWHOIS runs 100% in the browser without paid API keys or a global crawl database:

- **Global Reverse WHOIS / Reverse IP / Reverse NS search:** Public registries do not support searching by person name, email, or nameserver. Use the built-in pivot links to ViewDNS, SecurityTrails, DomainTools, Shodan, or Censys.
- **Multi-year passive DNS / full hosting history:** Requires commercial archives. ZetaWHOIS shows RDAP lifecycle events, local browser snapshot comparisons, and links to ViewDNS IP History, SecurityTrails, Wayback Machine, and `crt.sh`.
- **GDPR-redacted ownership records:** Many registrars hide personal registrant details under privacy regulations; formal legal verification requires contacting the authoritative registrar or RIR directly.

## Local Development

```bash
npm install
npm run dev      # Starts dev server on port 3000
npm run lint     # TypeScript type-check
npm run build    # Produces static ./dist bundle for GitHub Pages
```

## Deploy to GitHub Pages

`vite.config.ts` already sets `base: './'` so the built app works cleanly on both custom domains and `https://<username>.github.io/ZetaWHOIS/` subpaths.

1. Push this repository to GitHub as `ZetaWHOIS`.
2. Add `.github/workflows/pages.yml` using `actions/checkout@v4`, `actions/setup-node@v4`, `npm ci`, `npm run build`, `actions/upload-pages-artifact@v3` (`path: ./dist`), and `actions/deploy-pages@v4`.
3. In GitHub, open **Settings → Pages → Source** and select **GitHub Actions**.

## Disclaimer

All WHOIS/RDAP, DNS, ASN, and IP information is collected from publicly available third-party sources. ZetaWHOIS and Tekzilver assume no responsibility for errors, omissions, or inaccuracies. Always verify critical records independently with authoritative registries for legal or evidentiary proceedings.

## License & Attribution

Released under the [MIT License](LICENSE). You are free to use, modify, and distribute this project provided you retain the copyright notice and display attribution to **ZetaWHOIS — Powered by Tekzilver**.
