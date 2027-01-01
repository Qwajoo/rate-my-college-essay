// Shared shell for the six essay-type tool pages (/common-app-essay-grader/,
// /uc-piq-grader/, /supplemental-essay-grader/, /college-essay-hook-rater/,
// /college-essay-topic-rater/, /transfer-essay-grader/): the same ultramarine
// stage and EssayGrader as the home page, preset to the page's own essay type
// with the worked example pre-scored against that type, then the page's
// reading sections and a closing band back to the tool.
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import EssayGrader from "./EssayGrader";
import { uiStringsFor } from "@/lib/ui-strings";
import { SAMPLE_ESSAY, scoreDraft, type EssayTypeId } from "@/lib/grading";
import { RichText } from "./rich-text";
import type { PageContent, PageSection } from "@/lib/content";
import type { Route, SiteConfig } from "@/lib/site-config";

const TYPE_BY_PATH: Record<string, EssayTypeId> = {
  "/common-app-essay-grader/": "common-app",
  "/uc-piq-grader/": "uc-piq",
  "/supplemental-essay-grader/": "supplemental",
  "/college-essay-hook-rater/": "hook",
  "/college-essay-topic-rater/": "topic",
  "/transfer-essay-grader/": "transfer",
};

function SectionBlock({ section }: { section: PageSection }) {
  return (
    <section className="page-section doc-section" id={section.id}>
      <div className="ss-container">
        <div className="doc-body">
          <h2>{section.title}</h2>
          {section.body ? <RichText text={section.body} className="section-lead" /> : null}
          {section.items?.length ? (
            <ol className="doc-items">
              {section.items.map((item) => (
                <li key={item.title}>
                  <h3>{item.title}</h3>
                  <RichText text={item.body} />
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      </div>
    </section>
  );
}

export default function ToolPage({
  route,
  content,
  config,
}: {
  route: Route;
  content: PageContent;
  config: SiteConfig;
}) {
  const s = uiStringsFor("en");
  const typeId = TYPE_BY_PATH[route.path] ?? "common-app";
  const initialReport = scoreDraft(SAMPLE_ESSAY, typeId);
  const sections = content.sections ?? [];

  return (
    <>
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <section className="ss-hero ss-lines ss-field-stage" id="tool" aria-labelledby="tool-h1">
          <div className="ss-container">
            <div className="ss-hero-head">
              <h1 id="tool-h1">{content.h1}</h1>
            </div>
            <div className="ss-hero-tool">
              <EssayGrader
                strings={s}
                initialDraft={SAMPLE_ESSAY}
                initialType={typeId}
                initialReport={initialReport}
              />
            </div>
            <div className="ss-hero-intro">
              <RichText text={content.heroText ?? ""} />
            </div>
          </div>
        </section>
        {sections.map((section) => (
          <SectionBlock key={section.id} section={section} />
        ))}
        <section className="closing-band" aria-labelledby="closing-h">
          <div className="ss-container closing-inner">
            <h2 id="closing-h">Score your draft now</h2>
            <Link className="closing-cta" href="#tool">
              Score my draft free
            </Link>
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
