// Shared shell for the six type-specific grader pages: the same bluebook
// stage as home with the essay type preset to the page's own target, then
// the page's approved sections on paper, then a short closing that hands
// the visitor back to the tool instead of away from it. One component
// factory keeps all six pages in step with the home render.
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import EssayGrader from "./EssayGrader";
import { RichText } from "./rich-text";
import { uiStringsFor } from "@/lib/ui-strings";
import { SAMPLE_ESSAY, scoreDraft, type EssayTypeId } from "@/lib/grading";
import type { PageContent, PageSection } from "@/lib/content";
import type { Route, SiteConfig } from "@/lib/site-config";

type SectionItem = { title: string; body: string };
type SectionStep = { title: string; body: string };
type FaqEntry = { question: string; answer: string };

const HOOK_SAMPLE = `My grandmother mailed me a kitchen timer the week I left for college, the brass kind that ticks. I assumed it was a joke about my deadlines until I found the note taped to the box: "Everything worth cooking takes longer than you planned." I have thought about that timer every time I have quit something early — and last spring, for the first time, I did not quit.`;

const TOPIC_SAMPLE = `I want to write my Common App essay about founding my school's only Quiz Bowl team. I know "found a club" essays are everywhere, so my angle is the weekly failure loop: writing questions wrong, getting buzzed under by my own teammates, and slowly learning to write questions nobody — including me — can predict.`;

function draftFor(typeId: EssayTypeId): string {
  if (typeId === "hook") return HOOK_SAMPLE;
  if (typeId === "topic") return TOPIC_SAMPLE;
  return SAMPLE_ESSAY;
}

function Steps({ steps }: { steps: SectionStep[] }) {
  return (
    <ol className="steps">
      {steps.map((step, i) => (
        <li key={i}>
          <span className="num" aria-hidden="true">
            {i + 1}
          </span>
          <div>
            <h3>{step.title}</h3>
            <RichText text={step.body} className="step-body" />
          </div>
        </li>
      ))}
    </ol>
  );
}

function Cards({ items }: { items: SectionItem[] }) {
  return (
    <div className="cards">
      {items.map((item, i) => (
        <article key={i} className="card">
          <h3>{item.title}</h3>
          <RichText text={item.body} className="card-body" />
        </article>
      ))}
    </div>
  );
}

function SectionBlock({ section, faq }: { section: PageSection; faq: FaqEntry[] }) {
  const items = (section.items ?? []) as SectionItem[];
  const steps = (section.steps ?? []) as SectionStep[];
  const heading = (
    <div className="sec-prose">
      <h2 id={`${section.id}-h`}>{section.title}</h2>
      {section.body ? <RichText text={section.body} className="sec-body" /> : null}
    </div>
  );

  if (section.id === "faq") {
    return (
      <section className="ss-section" id="faq" aria-labelledby={`${section.id}-h`}>
        <div className="ss-container sec-grid">
          {heading}
          <div className="faq-list">
            {faq.map((entry, i) => (
              <details key={i} className="faq-row">
                <summary>{entry.question}</summary>
                <RichText text={entry.answer} className="faq-a" />
              </details>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="ss-section" id={section.id} aria-labelledby={`${section.id}-h`}>
      <div className={`ss-container${steps.length ? " sec-grid" : ""}`}>
        {heading}
        {steps.length ? <Steps steps={steps} /> : null}
        {items.length ? <Cards items={items} /> : null}
      </div>
    </section>
  );
}

export function makeToolPage({ typeId }: { typeId: EssayTypeId }) {
  const draft = draftFor(typeId);
  const initialReport = scoreDraft(draft, typeId);

  return function ToolPage({
    route,
    content,
    config,
  }: {
    route: Route;
    content: PageContent;
    config: SiteConfig;
  }) {
    const s = uiStringsFor("en");
    const sections = content.sections ?? [];
    const tool = sections.find((sec) => sec.id === "tool");
    const rest = sections.filter((sec) => sec.id !== "tool");
    const faq = (content.faq ?? []) as FaqEntry[];

    return (
      <>
        <SiteHeader config={config} currentPath={route.path} />
        <main id="main">
          <section className="ss-hero ss-lines ss-field-stage" id="tool" aria-labelledby="stage-h1">
            <div className="ss-container">
              <div className="ss-hero-head">
                <h1 id="stage-h1">{content.h1}</h1>
              </div>
              <div className="ss-hero-tool">
                <EssayGrader
                  strings={s}
                  initialDraft={draft}
                  initialType={typeId}
                  initialReport={initialReport}
                />
              </div>
              <div className="ss-hero-intro">
                <RichText text={content.heroText ?? ""} />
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
                <p className="stage-status">{s.statusStripNote}</p>
                {tool?.steps?.length ? (
                  <Steps steps={tool.steps as SectionStep[]} />
                ) : null}
              </div>
            </div>
          </section>
          {rest.map((section) => (
            <SectionBlock key={section.id} section={section} faq={faq} />
          ))}
          <section className="closing-band" aria-labelledby="closing-h">
            <div className="ss-container closing-inner">
              <h2 id="closing-h">{tool?.title ?? content.h1}</h2>
              <Link className="closing-cta" href="#tool">
                {content.ctas?.[0]?.label ?? "Score my draft"}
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
  };
}
