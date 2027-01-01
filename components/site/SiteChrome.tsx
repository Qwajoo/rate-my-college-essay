"use client";
// The shared chrome: the approved comp's ultramarine header band and footer
// band on every page. The header calls usePathname so aria-current never
// depends on the page passing currentPath (an optional currentPath prop can
// override it). Config arrives as props from each registered page — a client
// component never imports lib/site-config. One header row on phones: brand,
// menu.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SiteEvents } from "@/components/SiteEvents";
import { AccountArea } from "@/components/AccountArea";
import SiteMobileMenu from "./SiteMobileMenu";
import { uiStringsFor } from "@/lib/ui-strings";
import type { SiteConfig } from "@/lib/site-config";

const BRAND = "Rate My College Essay";
// Supplied literal — reading the clock during render breaks hydration across
// New Year, so the copyright year is a constant.
const YEAR = "2027";

// The comp's brand mark: a white exam-paper square with an ultramarine text
// rule and one short red pen rule.
function BrandMark() {
  return (
    <svg
      className="brand-mark"
      width="34"
      height="34"
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="5" fill="#FFFFFF" />
      <rect x="9" y="9" width="18" height="3" rx="1.5" fill="#2338C9" />
      <rect x="9" y="16" width="12" height="3" rx="1.5" fill="#9AA3C4" />
      <rect
        x="20.5"
        y="22.5"
        width="12.5"
        height="3"
        rx="1.5"
        transform="rotate(-7 20.5 22.5)"
        fill="#C8203C"
      />
    </svg>
  );
}

export function SiteHeader({
  config,
  currentPath,
}: {
  config: SiteConfig;
  currentPath?: string;
}) {
  const pathname = usePathname();
  const path = currentPath ?? pathname;
  const nav = config.nav ?? [];
  const s = uiStringsFor("en");
  return (
    <header className="ss-header">
      {/* Load the design's two faces once, on every page, with display=swap. */}
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:opsz,wght@6..96,400;6..96,500;6..96,600;6..96,700&family=Karla:ital,wght@0,400;0,500;0,600;0,700&display=swap"
      />
      <a className="skip-link" href="#main">
        {s.skipToContent}
      </a>
      <div className="ss-header-row ss-container">
        <Link href="/" className="brand" aria-label={`${BRAND} — home`}>
          {config.brandLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={config.brandLogo} alt="" width={30} height={30} />
          ) : (
            <BrandMark />
          )}
          <span className="brand-name">{BRAND}</span>
        </Link>
        <nav className="nav-links" aria-label="Primary">
          {nav.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={link.href === path ? "page" : undefined}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="site-header-actions">
          <span className="site-header-account">
            <AccountArea pricingHref="/pricing/" />
          </span>
          <SiteMobileMenu links={nav.map((link) => ({ href: link.href, label: link.label }))} />
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const groups = config.footerGroups ?? [];
  return (
    <footer className="ss-footer">
      <div className="ss-container foot-grid">
        <div className="foot-about">
          <span className="brand-name">{BRAND}</span>
          {config.footerNote ? <p className="foot-note">{config.footerNote}</p> : null}
        </div>
        {groups.map((group) => (
          <div className="foot-col" key={group.title}>
            <p className="foot-head">{group.title}</p>
            <ul>
              {group.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href}>{link.label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="ss-container foot-legal">
        <p>© {YEAR} {BRAND}</p>
        <p>
          Questions: <a href="mailto:hello@ratemycollegeessay.com">hello@ratemycollegeessay.com</a>
        </p>
      </div>
      <SiteEvents />
    </footer>
  );
}
