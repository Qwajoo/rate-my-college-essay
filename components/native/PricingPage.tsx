"use client";
// /pricing/ — the plans. A monthly/yearly toggle switches which Pro card is
// shown (both cards stay in the page's HTML); the free lane and the credit
// pack are shared and appear once. Paid actions go straight to this tier's
// checkout at /api/pay/checkout and only activate once /api/pay/status
// reports the payment keys bound — otherwise the standing note explains the
// state instead of a dead button.
import { useEffect, useState } from "react";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { RichText } from "./rich-text";
import { fill } from "./fill";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageContent, PageCta, PageSection } from "@/lib/content";
import type { Route, SiteConfig } from "@/lib/site-config";

// content's product names → the pricing contract's tier ids on checkout.
const TIER_IDS: Record<string, string> = {
  pro: "pro",
  "pro-yearly": "pro-annual",
  "pack-160": "pack",
};

type PlanKind = "free" | "pro" | "proYearly" | "pack" | "plain";

const PLAN_KIND: Record<string, PlanKind> = {
  Free: "free",
  Pro: "pro",
  "Pro (yearly)": "proYearly",
  "Credit pack": "pack",
};

const PRICE_MAIN: Record<PlanKind, string> = {
  free: "$0",
  pro: "$9",
  proYearly: "$90",
  pack: "$4.99",
  plain: "",
};

const PRICE_SUB: Record<PlanKind, string> = {
  free: "",
  pro: "/ month",
  proYearly: "/ year",
  pack: " once",
  plain: "",
};

function CheckoutLink({
  cta,
  tier,
  ready,
}: {
  cta: PageCta;
  tier: string;
  ready: boolean | null;
}) {
  if (ready === false) return null;
  return (
    <a
      className="ss-primary plan-cta"
      href={`/api/pay/checkout?plan=${tier}`}
      rel="nofollow"
      data-shipsite-checkout
      data-product={tier}
      data-shipsite-offer={tier}
      data-shipsite-cta
      data-shipsite-moment="page"
      aria-disabled={ready === null ? true : undefined}
    >
      {cta.label}
    </a>
  );
}

export default function PricingPage({
  route,
  content,
  config,
}: {
  route: Route;
  content: PageContent;
  config: SiteConfig;
}) {
  const s = uiStringsFor("en");
  const [billing, setBilling] = useState<"month" | "year">("month");
  const [payReady, setPayReady] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/pay/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (alive) setPayReady(Boolean(data && (data.ready ?? data.keysBound)));
      })
      .catch(() => {
        if (alive) setPayReady(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const sections = content.sections ?? [];
  const plans = sections.find((sec) => sec.id === "plans");
  const comparison = sections.find((sec) => sec.id === "comparison");
  const faqSection = sections.find((sec) => sec.id === "faq");
  const faq = (content.faq ?? []) as { question: string; answer: string }[];
  const freeCta = content.ctas?.find((cta) => !cta.action) ?? content.ctas?.[0];
  const checkoutCtas: Record<string, PageCta> = {};
  for (const cta of content.ctas ?? []) {
    if (cta.action === "checkout" && cta.product) checkoutCtas[cta.product] = cta;
  }
  const table = comparison?.table;
  const checked = table?.lastCheckedAt;

  return (
    <>
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <section className="page-hero pricing-hero" aria-labelledby="pricing-h1">
          <div className="ss-container">
            <h1 id="pricing-h1">{content.h1}</h1>
            <RichText text={content.heroText} className="lede" />
            {freeCta ? (
              <div className="stage-ctas">
                <a href={freeCta.href} className="ss-primary">
                  {freeCta.label}
                </a>
              </div>
            ) : null}
          </div>
        </section>

        {plans ? (
          <section className="page-section" id="plans">
            <div className="ss-container">
              <h2>{plans.title}</h2>
              <RichText text={plans.body} className="section-lead" />
              <div className="billing-toggle" role="group" aria-label="Billing period">
                <button
                  type="button"
                  className="toggle-btn"
                  aria-pressed={billing === "month"}
                  onClick={() => setBilling("month")}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  className="toggle-btn"
                  aria-pressed={billing === "year"}
                  onClick={() => setBilling("year")}
                >
                  Yearly (save 17%)
                </button>
              </div>
              <div className="plan-grid">
                {plans.items?.map((item) => {
                  const kind = PLAN_KIND[item.title] ?? "plain";
                  const visible =
                    kind === "pro" ? billing === "month" : kind === "proYearly" ? billing === "year" : true;
                  const proCta =
                    kind === "pro"
                      ? checkoutCtas["pro"]
                      : kind === "proYearly"
                        ? checkoutCtas["pro-yearly"]
                        : kind === "pack"
                          ? checkoutCtas["pack-160"]
                          : undefined;
                  const tier =
                    kind === "pro"
                      ? "pro"
                      : kind === "proYearly"
                        ? "pro-annual"
                        : kind === "pack"
                          ? "pack"
                          : "";
                  return (
                    <article
                      className="plan-card"
                      key={item.title}
                      data-featured={kind === "pro" ? "true" : undefined}
                      hidden={!visible}
                    >
                      <p className="plan-name">{item.title}</p>
                      {PRICE_MAIN[kind] ? (
                        <p className="plan-price">
                          {PRICE_MAIN[kind]}
                          {PRICE_SUB[kind] ? <small>{PRICE_SUB[kind]}</small> : null}
                        </p>
                      ) : null}
                      <RichText text={item.body} className="plan-body" />
                      {kind === "free" && freeCta ? (
                        <Link href={freeCta.href} className="ss-primary plan-cta">
                          {freeCta.label}
                        </Link>
                      ) : null}
                      {proCta && tier ? (
                        <CheckoutLink cta={proCta} tier={tier} ready={payReady} />
                      ) : null}
                    </article>
                  );
                })}
              </div>
              {payReady !== true ? (
                <p className="billing-note">{s.billingStateNote}</p>
              ) : null}
            </div>
          </section>
        ) : null}

        {comparison && table ? (
          <section className="page-section" id="comparison">
            <div className="ss-container">
              <h2>{comparison.title}</h2>
              <RichText text={comparison.body} className="section-lead" />
              <figure className="compare-wrap ss-scroll">
                <table className="compare-table">
                  {table.caption ? <caption className="compare-caption">{table.caption}</caption> : null}
                  <thead>
                    <tr>
                      {table.columns.map((column) => (
                        <th key={column} scope="col">
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.map((row, i) => (
                      <tr key={i}>
                        {row.cells.map((cell, j) => (
                          <td key={j}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <figcaption className="compare-note">
                  {checked ? fill(s.tableCheckedTemplate, { date: checked }) : null}
                </figcaption>
              </figure>
            </div>
          </section>
        ) : null}

        {faqSection && faq.length ? (
          <section className="page-section pricing-faq" id={faqSection.id}>
            <div className="ss-container">
              <h2>{faqSection.title}</h2>
              <RichText text={faqSection.body} className="section-lead" />
              <div className="faq-list">
                {faq.map((entry) => (
                  <details key={entry.question} className="faq-row">
                    <summary>{entry.question}</summary>
                    <RichText text={entry.answer} className="faq-a" as="p" />
                  </details>
                ))}
              </div>
            </div>
          </section>
        ) : null}
        {content.updatedAt ? (
          <div className="ss-container">
            <p className="freshness">
              Last updated:{" "}
              <time dateTime={content.updatedAt}>
                {new Date(`${content.updatedAt}T00:00:00Z`).toLocaleDateString("en-US", {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                  timeZone: "UTC",
                })}
              </time>
            </p>
          </div>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
