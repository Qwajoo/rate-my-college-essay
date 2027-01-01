"use client";
// /college-essay-hook-rater/ — the tool variant. One grading engine, preset
// here for opening paragraphs: the page's worked example is preloaded and
// pre-scored (marked as a sample), the essay-type sits on the hook mode, and
// the approved content sections render verbatim around the tool.
import { useMemo } from "react";
import Link from "next/link";

import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { scoreDraft } from "@/lib/grading";
import type { PageContent, PageSection, Route, SiteConfig } from "@/lib/content";

import { RichText } from "./rich-text";
import EssayGrader from "./EssayGrader";

// The worked example the page copy quotes verbatim (average on purpose —
// smooth openings are exactly where the rubric has something to say).
const COURT_OPENING =
  "The crowd roared as I sprinted down the court, three seconds left, the whole season balanced on my next touch.";

export default function HookRaterPage({
  route,
  content,
  config,
}: {
  route: Route;
  content: PageContent;
  config: SiteConfig;
}) {
  const s = uiStringsFor("en");
  const initialReport = useMemo(() => scoreDraft(COURT_OPENING, "hook"), []);

  const tool = content.sections.find((sec) => sec.id === "hook-rater-tool");
  const faqSection = content.sections.find((sec) => sec.id === "faq");
  const sections = content.sections.filter(
    (sec) => sec.id !== "hook-rater-tool" && sec.id !== "faq",
  );

  const renderItems = (section: PageSection) =>
    section.items?.length ? (
      <div className="cards">
        {section.items.map((item) => (
          <article className="card" key={item.title}>
            <h3>{item.title}</h3>
            <RichText text={item.body} />
          </article>
        ))}
      </div>
    ) : null;

  return (
    <>
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <section className="page-hero" aria-labelledby="hook-h1">
          <div className="ss-container">
            <h1 id="hook-h1">{content.h1}</h1>
            <RichText text={content.heroText} className="lede" />
            {content.ctas?.length ? (
              <div className="stage-ctas">
                {content.ctas.map((cta, i) => (
                  <Link
                    key={cta.href}
                    href={cta.href}
                    className={i === 0 ? "ss-primary" : "stage-ghost-link"}
                  >
                    {cta.label}
                  </Link>
                ))}
              </div>
            ) : null}
          </div>
        </section>

        {tool ? (
          <>
            <section className="page-section" aria-labelledby={`hook-${tool.id}-h`}>
              <div className="ss-container">
                <h2 id={`hook-${tool.id}-h`}>{tool.title}</h2>
                <RichText text={tool.body} className="section-lead" />
              </div>
            </section>
            {/* The tool section carries the stable id the page's actions
                target — same engine, same section contract as the home page. */}
            <EssayGrader
              strings={s}
              sectionId={tool.id}
              initialDraft={COURT_OPENING}
              initialType="hook"
              initialReport={initialReport}
            />
            {tool.items?.length ? (
              <section className="page-section">
                <div className="ss-container">
                  <div className="cards">
                    {tool.items.map((item) => (
                      <article className="card" key={item.title}>
                        <h3>{item.title}</h3>
                        <RichText text={item.body} />
                      </article>
                    ))}
                  </div>
                </div>
              </section>
            ) : null}
          </>
        ) : null}

        {sections.map((section) => (
          <section className="page-section" id={section.id} key={section.id}>
            <div className="ss-container">
              <h2>{section.title}</h2>
              <RichText text={section.body} className="section-lead" />
              {renderItems(section)}
            </div>
          </section>
        ))}

        {content.faq?.length ? (
          <section className="page-section" id={faqSection?.id ?? "faq"}>
            <div className="ss-container">
              {faqSection ? (
                <>
                  <h2>{faqSection.title}</h2>
                  <RichText text={faqSection.body} className="section-lead" />
                </>
              ) : null}
              <div className="faq-list">
                {content.faq.map((entry, i) => (
                  <details key={i} className="faq-row">
                    <summary>{entry.question}</summary>
                    <RichText text={entry.answer} className="faq-a" />
                  </details>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        <section className="closing-band" aria-labelledby="hook-closing-h">
          <div className="ss-container closing-inner">
            <h2 id="hook-closing-h">Rate your hook now</h2>
            {content.ctas?.[0] ? (
              <Link className="closing-cta" href={`#${tool?.id ?? "tool"}`}>
                {content.ctas[0].label}
              </Link>
            ) : null}
          </div>
        </section>
        {content.updatedAt ? (
          <div className="ss-container">
            <p className="freshness">
              Last updated:{" "}
              <time dateTime={content.updatedAt}>
                {new Date(`${content.updatedAt}T00:00:00`).toLocaleDateString("en-US", {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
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
