// The home page: the bluebook exam desk. One unbroken ultramarine stage
// carries the h1, the live grader, the lead, the two approved CTAs and the
// status note; the approved sections follow on the pale paper field in
// content order. The score sheet arrives scored with the shipped worked
// example (marked as a sample), so the first screen already shows a real
// result on both widths.
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import EssayGrader from "./EssayGrader";
import { fill } from "./fill";
import { uiStringsFor } from "@/lib/ui-strings";
import {
  DIMENSION_LABELS,
  SAMPLE_ESSAY,
  SAMPLE_TYPE,
  scoreDraft,
  type DimensionKey,
} from "@/lib/grading";
import type { SiteConfig, Route } from "@/lib/site-config";
import { RichText } from "./rich-text";
import type { PageContent, PageSection } from "@/lib/content";

type SectionItem = { title: string; body: string };
type SectionStep = { title: string; body: string };
type TableRow = {
  cells: string[];
  status?: "working" | "expired" | "unconfirmed";
  observedAt?: string;
  sourceUrl?: string;
};

function StageSteps({ steps }: { steps: SectionStep[] }) {
  return (
    <ol className="stage-steps">
      {steps.map((step, i) => (
        <li key={i}>
          <span className="step-no" aria-hidden="true">
            {i + 1}
          </span>
          <div>
            <strong>{step.title}</strong>
            <RichText text={step.body} className="step-body" />
          </div>
        </li>
      ))}
    </ol>
  );
}

function Cards({
  items,
  modifier,
}: {
  items: SectionItem[];
  modifier?: (item: SectionItem, index: number) => string;
}) {
  return (
    <div className="cards">
      {items.map((item, i) => (
        <article key={i} className={modifier ? modifier(item, i) : "card"}>
          <h3>{item.title}</h3>
          <RichText text={item.body} className="card-body" />
        </article>
      ))}
    </div>
  );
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

function SectionBlock({
  section,
  strings: s,
}: {
  section: PageSection;
  strings: ReturnType<typeof uiStringsFor>;
}) {
  const items = (section.items ?? []) as SectionItem[];
  const steps = (section.steps ?? []) as SectionStep[];
  const heading = (
    <div className="sec-prose">
      <h2 id={`${section.id}-h`}>{section.title}</h2>
      <RichText text={section.body} className="sec-body" />
    </div>
  );

  if (section.id === "how-it-works") {
    return (
      <section className="ss-section" id={section.id} aria-labelledby={`${section.id}-h`}>
        <div className="ss-container sec-grid">
          {heading}
          <Steps steps={steps} />
        </div>
      </section>
    );
  }

  if (section.id === "rubric") {
    return (
      <section className="ss-section" id={section.id} aria-labelledby={`${section.id}-h`}>
        <div className="ss-container">
          {heading}
          <Cards items={items} />
        </div>
      </section>
    );
  }

  if (section.id === "worked-example") {
    return (
      <section className="ss-section" id={section.id} aria-labelledby={`${section.id}-h`}>
        <div className="ss-container sec-grid">
          {heading}
          <ScoreStrip />
        </div>
        <div className="ss-container">
          <Steps steps={steps} />
        </div>
      </section>
    );
  }

  if (section.id === "essay-types") {
    return (
      <section className="ss-section" id={section.id} aria-labelledby={`${section.id}-h`}>
        <div className="ss-container">
          {heading}
          <Cards items={items} />
        </div>
      </section>
    );
  }

  if (section.id === "free-vs-paid") {
    const table = section.table;
    const rows = (table?.rows ?? []) as TableRow[];
    const dates = rows.map((row) => row.observedAt ?? "").filter(Boolean).sort();
    const checked = dates.length ? dates[dates.length - 1] : "";
    const sources = Array.from(
      new Set(rows.map((row) => row.sourceUrl ?? "").filter(Boolean)),
    );
    return (
      <section className="ss-section" id={section.id} aria-labelledby={`${section.id}-h`}>
        <div className="ss-container">
          {heading}
          <Cards items={items} />
          {table ? (
            <figure className="compare-wrap ss-scroll">
              <table className="compare-table">
                <caption>{table.caption}</caption>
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
                  {rows.map((row, i) => (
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
                {sources.length ? (
                  <>
                    {" "}
                    {s.sourceLinkLabel}:{" "}
                    {sources.map((url, i) => (
                      <span key={url}>
                        {i > 0 ? ", " : ""}
                        <a href={url} rel="nofollow noopener" target="_blank">
                          {url.replace(/^https?:\/\/(www\.)?/, "")}
                        </a>
                      </span>
                    ))}
                  </>
                ) : null}
              </figcaption>
            </figure>
          ) : null}
          <p className="billing-note">{s.billingStateNote}</p>
        </div>
      </section>
    );
  }

  if (section.id === "limits") {
    return (
      <section className="ss-section" id={section.id} aria-labelledby={`${section.id}-h`}>
        <div className="ss-container">
          {heading}
          <Cards items={items} />
        </div>
      </section>
    );
  }

  if (section.id === "faq") {
    return (
      <section className="ss-section" id={section.id} aria-labelledby={`${section.id}-h`}>
        <div className="ss-container sec-grid">
          {heading}
          <div className="faq-list">
            {content_faq.map((entry, i) => (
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
      <div className="ss-container">
        {heading}
        {items.length ? <Cards items={items} /> : null}
      </div>
    </section>
  );
}

// The v1 -> v2 re-score strip, drawn from the engine's real numbers for the
// shipped worked example: 71 for the pasted draft, 94 for the revised one.
function ScoreStrip() {
  const v1: { key: DimensionKey; points: number; max: number }[] = [
    { key: "hook", points: 8, max: 15 },
    { key: "story", points: 14, max: 25 },
    { key: "reflection", points: 18, max: 25 },
    { key: "prompt", points: 18, max: 20 },
    { key: "structure", points: 13, max: 15 },
  ];
  const v2: { key: DimensionKey; points: number; max: number }[] = [
    { key: "hook", points: 15, max: 15 },
    { key: "story", points: 25, max: 25 },
    { key: "reflection", points: 21, max: 25 },
    { key: "prompt", points: 18, max: 20 },
    { key: "structure", points: 15, max: 15 },
  ];
  const s = uiStringsFor("en");
  const row = 34;
  const sheet = (x0: number, dims: typeof v1, total: number, label: string) => (
    <g>
      <text x={x0} y={20} className="strip-title">
        {label}
      </text>
      <text x={x0 + 196} y={20} className="strip-total">
        {total}
      </text>
      {dims.map((dim, i) => (
        <g key={dim.key} transform={`translate(${x0}, ${44 + i * row})`}>
          <text x={0} y={13} className="strip-label">
            {DIMENSION_LABELS[dim.key]}
          </text>
          <rect x={0} y={18} width={150} height={7} rx={3.5} className="strip-track" />
          <rect
            x={0}
            y={18}
            width={Math.max(4, Math.round((dim.points / dim.max) * 150))}
            height={7}
            rx={3.5}
            className={dim.key === "hook" && total === 71 ? "strip-fill pen" : "strip-fill"}
          />
          <text x={156} y={25} className="strip-value">
            {dim.points}/{dim.max}
          </text>
        </g>
      ))}
    </g>
  );
  return (
    <figure className="score-strip" data-shipsite-sample>
      <svg
        viewBox="0 0 560 250"
        role="img"
        aria-label={s.exampleStripLabel}
        className="strip-svg"
      >
        {sheet(16, v1, 71, s.exampleV1Label)}
        {sheet(300, v2, 94, s.exampleV2Label)}
      </svg>
      <figcaption className="strip-note">{s.exampleStripLabel}</figcaption>
    </figure>
  );
}

let content_faq: { question: string; answer: string }[] = [];

export default function HomePage({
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
  const toolSection = sections.find((sec) => sec.id === "tool");
  const rest = sections.filter((sec) => sec.id !== "tool");
  content_faq = (content.faq ?? []) as { question: string; answer: string }[];
  const initialReport = scoreDraft(SAMPLE_ESSAY, SAMPLE_TYPE);

  return (
    <>
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <section className="ss-hero ss-lines ss-field-stage" aria-labelledby="stage-h1">
          <div className="ss-container">
            <div className="ss-hero-head">
              <h1 id="stage-h1">{content.h1}</h1>
            </div>
            <div className="ss-hero-tool">
              <EssayGrader
                strings={s}
                initialDraft={SAMPLE_ESSAY}
                initialType={SAMPLE_TYPE}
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
              {toolSection?.steps?.length ? (
                <StageSteps steps={toolSection.steps as SectionStep[]} />
              ) : null}
            </div>
          </div>
        </section>
        {rest.map((section) => (
          <SectionBlock key={section.id} section={section} strings={s} />
        ))}
        <section className="closing-band" aria-labelledby="closing-h">
          <div className="ss-container closing-inner">
            <h2 id="closing-h">{toolSection?.title ?? content.h1}</h2>
            {content.ctas?.[0] ? (
              <Link className="closing-cta" href={content.ctas[0].href}>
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
