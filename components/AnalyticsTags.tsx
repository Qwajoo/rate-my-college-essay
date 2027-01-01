"use client";

// The site's measurement tags (lib/site-config.json, key analyticsTags), loaded
// once per page on production builds only. The component renders nothing: its
// effect reads the owner's tags and appends each vendor's loader with
// document.createElement("script"). Every vendor bootstrap here is ordinary
// code, never script text, and every URL in this file is one of the vendors'
// own loader addresses (googletagmanager.com, clarity.ms,
// static.cloudflareinsights.com) or the Plausible src read from the config.
import { useEffect } from "react";
import { siteConfig } from "../lib/site-config";

type PlausibleTags = { src?: unknown; domain?: unknown };
type AnalyticsTags = {
  ga4?: unknown;
  clarity?: unknown;
  gtm?: unknown;
  cloudflare?: unknown;
  plausible?: PlausibleTags;
};

type DataLayerWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
};

const tagText = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

export default function AnalyticsTags() {
  useEffect(() => {
    // Preview and local builds load no measurement tag at all.
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;

    const tags: AnalyticsTags = (siteConfig as { analyticsTags?: AnalyticsTags }).analyticsTags ?? {};
    const head = document.head;

    const hasScript = (src: string) => head.querySelector(`script[src="${src}"]`) !== null;
    const appendScript = (src: string, attrs: Record<string, string> = {}) => {
      if (!src || hasScript(src)) return;
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      for (const [name, value] of Object.entries(attrs)) script.setAttribute(name, value);
      head.appendChild(script);
    };

    // GA4 (analyticsTags.ga4)
    const ga4 = tagText(tags.ga4);
    if (ga4 && !hasScript(`https://www.googletagmanager.com/gtag/js?id=${ga4}`)) {
      const gaWindow = window as DataLayerWindow;
      gaWindow.dataLayer = gaWindow.dataLayer || [];
      gaWindow.gtag = function gtag() {
        gaWindow.dataLayer!.push(arguments);
      };
      gaWindow.gtag!("js", new Date());
      gaWindow.gtag!("config", ga4);
      appendScript(`https://www.googletagmanager.com/gtag/js?id=${ga4}`);
    }

    // Microsoft Clarity (analyticsTags.clarity)
    const clarity = tagText(tags.clarity);
    if (clarity && !hasScript(`https://www.clarity.ms/tag/${clarity}`)) {
      const clarityWindow = window as DataLayerWindow;
      clarityWindow.clarity =
        clarityWindow.clarity ||
        function clarity() {
          (clarityWindow.clarity!.q = clarityWindow.clarity!.q || []).push(arguments);
        };
      appendScript(`https://www.clarity.ms/tag/${clarity}`);
    }

    // Google Tag Manager (analyticsTags.gtm)
    const gtm = tagText(tags.gtm);
    if (gtm && !hasScript(`https://www.googletagmanager.com/gtm.js?id=${gtm}`)) {
      const gtmWindow = window as DataLayerWindow;
      gtmWindow.dataLayer = gtmWindow.dataLayer || [];
      gtmWindow.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      appendScript(`https://www.googletagmanager.com/gtm.js?id=${gtm}`);
    }

    // Cloudflare Web Analytics (analyticsTags.cloudflare)
    const cloudflare = tagText(tags.cloudflare);
    if (cloudflare && !hasScript("https://static.cloudflareinsights.com/beacon.min.js")) {
      appendScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: cloudflare }),
      });
    }

    // Plausible (analyticsTags.plausible, src read from the config, never written)
    const plausible = tags.plausible;
    const plausibleSrc = tagText(plausible?.src);
    if (plausibleSrc && !hasScript(plausibleSrc)) {
      try {
        if (new URL(plausibleSrc).protocol === "https:") {
          const domain = tagText(plausible?.domain);
          appendScript(plausibleSrc, domain ? { "data-domain": domain } : {});
        }
      } catch {
        // An invalid Plausible src is skipped, never thrown into the page.
      }
    }
  }, []);

  return null;
}
