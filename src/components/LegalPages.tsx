import React from 'react';
import { TekzilverMark } from './ZetaLogo';

export const PrivacyPolicyView: React.FC = () => {
  return (
    <article className="max-w-3xl mx-auto animate-panel-settle">
      <header className="pb-6 border-b border-slate-200 dark:border-slate-800">
        <p className="text-xs font-semibold text-blue-700 dark:text-blue-400 mb-1.5">
          ZetaWHOIS · Legal &amp; Privacy
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Privacy Policy
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          We collect no personal information, no query logs, and no tracking data.
        </p>
      </header>

      <div className="mt-6 space-y-6 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
        <section>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-2">
            1. Zero Data Collection
          </h2>
          <p>
            ZetaWHOIS runs entirely inside your web browser. Neither ZetaWHOIS nor Tekzilver operates a backend database, collects personal information, tracks which domains or IP addresses you search, or records your IP address, identity, or case notes.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-2">
            2. No Cookies, Analytics, or Advertising
          </h2>
          <p>
            This application uses no advertising trackers, no analytics scripts, no telemetry, and no third-party marketing cookies.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-2">
            3. Direct Browser-to-Registry Lookups
          </h2>
          <p>
            When you run a lookup, your browser communicates directly over encrypted HTTPS with publicly available infrastructure to fetch records — specifically Cloudflare DNS-over-HTTPS, Google Public DNS-over-HTTPS, IANA/authoritative RDAP servers (including regional Internet registries ARIN, RIPE NCC, APNIC, LACNIC, and AFRINIC via <span className="font-mono text-xs">rdap.org</span>), and <span className="font-mono text-xs">ipwho.is</span> for optional ASN/geolocation enrichment. Requests are sent with <span className="font-mono text-xs">no-referrer</span> and without credentials. Those external providers govern their own network logs under their respective privacy policies.
          </p>
          <p className="mt-2">
            Private, loopback, and reserved IP ranges (for example, <span className="font-mono text-xs">10.0.0.0/8</span>, <span className="font-mono text-xs">192.168.0.0/16</span>, and <span className="font-mono text-xs">127.0.0.1</span>) are identified locally and are never transmitted to external lookup providers.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-2">
            4. Zero Saved Search History or Report Data
          </h2>
          <p>
            For strict privacy on shared or investigative workstations, ZetaWHOIS never saves your searched domains, IP addresses, DNS/WHOIS results, lookup history, case references, analyst names, or report notes in <span className="font-mono text-xs">localStorage</span>, <span className="font-mono text-xs">sessionStorage</span>, or cookies. Everything lives strictly in temporary memory while the current browser tab is open and is permanently erased when you click <strong>History → Clear All History &amp; Results</strong>, refresh the page, or close the browser. Only your non-sensitive light/dark display theme preference is remembered locally.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-2">
            5. Operational Confidentiality
          </h2>
          <p>
            If you are conducting sensitive cybersecurity or law enforcement investigations, please be aware that third-party DNS and RDAP providers may observe the IP address of the workstation performing the lookup and the domain or IP being queried. Use your organization’s approved VPN, proxy, or operational security procedures where required.
          </p>
        </section>

        <footer className="pt-6 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <span>ZetaWHOIS · Powered by</span>
          <TekzilverMark compact />
        </footer>
      </div>
    </article>
  );
};

export const DisclaimerView: React.FC = () => {
  return (
    <article className="max-w-3xl mx-auto animate-panel-settle">
      <header className="pb-6 border-b border-slate-200 dark:border-slate-800">
        <p className="text-xs font-semibold text-blue-700 dark:text-blue-400 mb-1.5">
          ZetaWHOIS · Legal Notice
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Disclaimer
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Important limitations regarding publicly sourced WHOIS, RDAP, DNS, and IP data.
        </p>
      </header>

      <div className="mt-6 space-y-6 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
        <section>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-2">
            1. No Responsibility for Errors or Inaccuracies
          </h2>
          <p>
            All domain registration, WHOIS/RDAP, DNS, reverse DNS, ASN, and geolocation information displayed by ZetaWHOIS is retrieved directly from publicly available third-party sources. ZetaWHOIS and Tekzilver do not create, verify, modify, or guarantee the accuracy, completeness, timeliness, or reliability of this information, and assume no liability or responsibility for any errors, omissions, delays, or inaccuracies contained in any screen view, exported file, or printed report.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-2">
            2. Public Source &amp; Registry Limitations
          </h2>
          <p>
            Domain owners may enable privacy/proxy services or redaction under data protection regulations (such as GDPR). Some country-code top-level domain registries restrict direct browser queries (CORS), and DNS records may change rapidly or appear differently across global caching resolvers. IP geolocation estimates reflect approximate network routing data and must never be treated as proof of a physical street address or individual identity.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-2">
            3. Evidentiary &amp; Law Enforcement Verification
          </h2>
          <p>
            This tool is provided on an “as is” and “as available” basis for informational, triage, and investigative support purposes only. It does not constitute legal advice or official certification of record. For formal legal proceedings, subpoenas, warrants, or evidentiary filings, always confirm records independently directly with the authoritative domain registrar, domain registry, or regional Internet registry (ARIN, RIPE NCC, APNIC, LACNIC, or AFRINIC).
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-2">
            4. Third-Party External Links
          </h2>
          <p>
            Expanded views include convenience links to independent external services (such as ICANN Lookup, VirusTotal, urlscan.io, crt.sh, ViewDNS, SecurityTrails, Wayback Machine, AbuseIPDB, and Shodan). ZetaWHOIS and Tekzilver do not endorse or control those websites and are not responsible for their content, availability, or privacy practices.
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-2">
            5. Authorized Use
          </h2>
          <p>
            Users are solely responsible for ensuring that their use of ZetaWHOIS and any resulting data complies with applicable laws, agency policies, and registry terms of service.
          </p>
        </section>

        <footer className="pt-6 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <span>ZetaWHOIS · Powered by</span>
          <TekzilverMark compact />
        </footer>
      </div>
    </article>
  );
};
