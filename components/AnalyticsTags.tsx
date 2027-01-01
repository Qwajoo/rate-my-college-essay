"use client";

import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[] };
type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  clarity?: ClarityFn;
};

// Append one vendor script to the head, skipping a tag already on the page
// (hydration or a remount must never duplicate a working tag).
function appendScript(src: string, attrs: Record<string, string> = {}, defer = false): void {
  if (document.querySelector(`script[src="${src}"]`)) return;
  const script = document.createElement("script");
  script.src = src;
  if (defer) {
    script.defer = true;
  } else {
    script.async = true;
  }
  for (const [name, value] of Object.entries(attrs)) script.setAttribute(name, value);
  document.head.appendChild(script);
}

/**
 * The site's analytics loader. Renders nothing; on the production build only,
 * one effect reads siteConfig.analyticsTags and installs every configured
 * tag: the vendor bootstrap is ordinary code (never script text), then the
 * vendor's own script element is appended to document.head.
 *
 * Every address named here is a vendor bootstrap host:
 *   - GA4 / GTM: www.googletagmanager.com
 *   - Clarity: www.clarity.ms
 *   - Cloudflare Web Analytics: static.cloudflareinsights.com
 *   - Plausible: read from siteConfig.analyticsTags.plausible.src, never
 *     written here.
 */
export default function AnalyticsTags() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = siteConfig.analyticsTags;
    if (!tags) return;

    if (tags.ga4) {
      const win = window as AnalyticsWindow;
      win.dataLayer = win.dataLayer || [];
      win.gtag = function gtag(...args: unknown[]) {
        (win.dataLayer as unknown[]).push(args);
      };
      win.gtag("js", new Date());
      win.gtag("config", tags.ga4);
      appendScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
    }

    if (tags.clarity) {
      const win = window as AnalyticsWindow;
      win.clarity =
        win.clarity ||
        function clarity(...args: unknown[]) {
          const fn = win.clarity as ClarityFn;
          fn.q = fn.q || [];
          fn.q.push(args);
        };
      appendScript(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
    }

    if (tags.gtm) {
      const win = window as AnalyticsWindow;
      win.dataLayer = win.dataLayer || [];
      win.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      appendScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`);
    }

    if (tags.cloudflare) {
      appendScript(
        "https://static.cloudflareinsights.com/beacon.min.js",
        { "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }) },
        true,
      );
    }

    if (tags.plausible) {
      try {
        if (new URL(tags.plausible.src).protocol === "https:") {
          appendScript(tags.plausible.src, { "data-domain": tags.plausible.domain }, true);
        }
      } catch {
        // An unparseable Plausible URL contributes no tag and never breaks the page.
      }
    }
  }, []);

  return null;
}
