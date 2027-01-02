import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { PageContent, PageSection } from "@/lib/content";
import type { Route, SiteConfig } from "@/lib/site-config";
import { RichText } from "./rich-text";

type Item = { title: string; body: string };

function exampleParts(body: string) {
  return body.split(/\n\s*\n/).map((part) => {
    const match = /^(Weak opening|Stronger opening|Admissions-officer coaching):\s*([\s\S]+)$/i.exec(part.trim());
    return match
      ? { label: match[1], text: match[2], kind: match[1].toLowerCase().startsWith("weak") ? "weak" : match[1].toLowerCase().startsWith("stronger") ? "strong" : "coach" }
      : { label: "", text: part, kind: "note" };
  });
}

function SectionView({ section }: { section: PageSection }) {
  const items = (section.items ?? []) as Item[];
  return (
    <section className={`hr-section hr-section-${section.id}`} id={section.id} aria-labelledby={`${section.id}-h`}>
      <div className="hr-container">
        <div className="hr-section-head">
          <h2 id={`${section.id}-h`}>{section.title}</h2>
          <RichText text={section.body} className="hr-prose" />
        </div>
        {section.id === "examples" ? (
          <div className="hr-examples">
            {items.map((item) => (
              <article className="hr-example" key={item.title}>
                <h3>{item.title}</h3>
                <div className="hr-example-parts">
                  {exampleParts(item.body).map((part, index) => (
                    <div className={`hr-example-part hr-example-${part.kind}`} key={index}>
                      {part.label ? <strong className="hr-part-label">{part.label}</strong> : null}
                      <RichText text={part.text} className="hr-part-text" />
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        ) : items.length ? (
          <div className={`hr-cards ${section.id === "rubric" ? "hr-rubric-grid" : ""}`}>
            {items.map((item) => (
              <article className="hr-card" key={item.title}>
                <h3>{item.title}</h3>
                <RichText text={item.body} className="hr-prose" />
              </article>
            ))}
          </div>
        ) : null}
        {section.id === "word-count" || section.id === "topic-rater" ? (
          <p className="hr-inline-cta">
            <Link href="/">Test this in the free essay grader →</Link>
          </p>
        ) : null}
      </div>
    </section>
  );
}

export default function HookRaterPage({ route, content, config }: { route: Route; content: PageContent; config: SiteConfig }) {
  return (
    <>
      <style>{`
        .hr-page{background:var(--background,#edeff6);color:var(--text,#101322);overflow-wrap:break-word;}
        .hr-container{width:min(1120px,100% - 40px);margin-inline:auto;}
        .hr-hero{background:#2338c9;color:#fff;padding:58px 0 52px;}
        .hr-hero-grid{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,.65fr);gap:36px;align-items:end;}
        .hr-eyebrow{font-size:.85rem;letter-spacing:.08em;text-transform:uppercase;color:rgba(255,255,255,.86);margin:0 0 14px;font-weight:700;}
        .hr-hero h1{color:#fff;font-size:clamp(2rem,4.6vw,3.65rem);line-height:1.08;margin:0 0 20px;max-width:18ch;}
        .hr-hero p{color:rgba(255,255,255,.94);font-size:1.1rem;max-width:64ch;}
        .hr-hero-actions{display:flex;flex-wrap:wrap;gap:12px;margin-top:26px;}
        .hr-btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:11px 20px;border-radius:9px;font-weight:700;font-size:1rem;text-decoration:none;line-height:1.25;border:2px solid transparent;}
        .hr-btn-primary{background:#fff;color:#1b2ca3;border-color:#fff;}
        .hr-btn-primary:hover{background:#eef0f8;}
        .hr-btn-ghost{color:#fff;border-color:rgba(255,255,255,.72);}
        .hr-btn-ghost:hover{background:rgba(255,255,255,.1);}
        .hr-hero-aside{background:#fff;color:#101322;border-radius:14px;padding:22px;border:1px solid #dde0ec;}
        .hr-hero-aside h2{font-size:1.25rem;margin:0 0 10px;color:#101322;}
        .hr-hero-aside p,.hr-hero-aside li{color:#101322;font-size:.98rem;}
        .hr-hero-aside ul{padding-left:20px;margin:10px 0 0;}
        .hr-hero a:focus-visible,.hr-hero button:focus-visible{outline:3px solid #fff;outline-offset:3px;}
        .hr-section{padding:52px 0;border-bottom:1px solid #dde0ec;scroll-margin-top:24px;}
        .hr-section:nth-of-type(even){background:#f4f5fb;}
        .hr-section-head{max-width:760px;margin-bottom:26px;}
        .hr-section-head h2{font-size:clamp(1.65rem,3vw,2.3rem);line-height:1.16;margin:0 0 14px;color:#101322;}
        .hr-prose{max-width:68ch;}
        .hr-prose p{margin:0 0 12px;}
        .hr-prose p:last-child{margin-bottom:0;}
        .hr-prose a,.hr-inline-cta a{color:#1b2ca3;text-decoration:underline;text-underline-offset:3px;font-weight:700;}
        .hr-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:18px;}
        .hr-card{background:#fff;border:1px solid #dde0ec;border-radius:14px;padding:22px;min-width:0;}
        .hr-card h3{font-size:1.2rem;line-height:1.25;margin:0 0 10px;color:#101322;}
        .hr-examples{display:grid;gap:20px;}
        .hr-example{background:#fff;border:1px solid #d6dae9;border-radius:14px;padding:24px;min-width:0;}
        .hr-example h3{font-size:1.3rem;margin:0 0 16px;color:#101322;}
        .hr-example-parts{display:grid;gap:12px;}
        .hr-example-part{border-radius:9px;padding:14px 16px;min-width:0;}
        .hr-example-part p{margin:4px 0 0;font-size:1rem;}
        .hr-part-label{display:block;font-size:.82rem;letter-spacing:.04em;text-transform:uppercase;font-family:var(--font-ui),system-ui,sans-serif;}
        .hr-example-weak{background:#fbeaed;border-left:4px solid #c8203c;}
        .hr-example-weak .hr-part-label{color:#8a1224;}
        .hr-example-strong{background:#edf0ff;border-left:4px solid #2338c9;}
        .hr-example-strong .hr-part-label{color:#1b2ca3;}
        .hr-example-coach{background:#f4f5fb;border-left:4px solid #6e7794;}
        .hr-example-coach .hr-part-label{color:#414867;}
        .hr-inline-cta{margin:22px 0 0;font-size:1.05rem;}
        .hr-rubric-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));}
        .hr-faq-list{display:grid;gap:10px;max-width:900px;}
        .hr-faq-list details{background:#fff;border:1px solid #dde0ec;border-radius:12px;padding:0;}
        .hr-faq-list summary{cursor:pointer;padding:18px 20px;font-weight:700;font-size:1.05rem;list-style-position:inside;}
        .hr-faq-list .hr-faq-a{padding:0 20px 18px;}
        .hr-closing{background:#2338c9;color:#fff;padding:44px 0;}
        .hr-closing-inner{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:20px;}
        .hr-closing h2{color:#fff;font-size:clamp(1.45rem,2.6vw,2rem);margin:0 0 8px;}
        .hr-closing p{color:rgba(255,255,255,.9);margin:0;max-width:62ch;}
        @media (max-width:760px){
          .hr-container{width:min(100% - 28px,1120px);}
          .hr-hero{padding:36px 0 34px;}
          .hr-hero-grid{grid-template-columns:minmax(0,1fr);gap:24px;}
          .hr-hero h1{font-size:2.15rem;}
          .hr-section{padding:36px 0;}
          .hr-example,.hr-card{padding:18px;}
          .hr-example-part{padding:12px 13px;}
          .hr-btn{width:100%;}
          .hr-closing .hr-btn{width:auto;}
        }
      `}</style>
      <div className="hr-page">
        <SiteHeader config={config} currentPath={route.path} />
        <main id="main">
          <section className="hr-hero" aria-labelledby="hook-rater-h1">
            <div className="hr-container hr-hero-grid">
              <div>
                <p className="hr-eyebrow">First-line feedback · No ghostwriting</p>
                <h1 id="hook-rater-h1">{content.h1}</h1>
                <RichText text={content.heroText} className="hr-prose" />
                {content.ctas?.length ? (
                  <div className="hr-hero-actions">
                    {content.ctas.map((cta, index) => (
                      <Link key={`${cta.href}-${index}`} href={cta.href} className={`hr-btn ${index === 0 ? "hr-btn-primary" : "hr-btn-ghost"}`}>
                        {cta.label}
                      </Link>
                    ))}
                  </div>
                ) : null}
              </div>
              <aside className="hr-hero-aside" aria-label="How to test an opening in the grader">
                <h2>Score a hook in three steps</h2>
                <ul>
                  <li>Open the grader on this site — no account needed.</li>
                  <li>Choose <strong>Opening hook only</strong> in the Essay type menu.</li>
                  <li>Paste your first sentence or opening paragraph and press Score.</li>
                </ul>
              </aside>
            </div>
          </section>
          {(content.sections ?? []).map((section) => (
            <SectionView key={section.id} section={section} />
          ))}
          {content.faq?.length ? (
            <section className="hr-section" id="faq" aria-labelledby="faq-h">
              <div className="hr-container">
                <div className="hr-section-head">
                  <h2 id="faq-h">College essay hook rater FAQ</h2>
                  <p className="hr-prose">Direct answers on first lines, topic choice, word counts, and what a hook score can and cannot tell you.</p>
                </div>
                <div className="hr-faq-list">
                  {content.faq.map((entry) => (
                    <details key={entry.question}>
                      <summary>{entry.question}</summary>
                      <RichText text={entry.answer} className="hr-prose hr-faq-a" />
                    </details>
                  ))}
                </div>
              </div>
            </section>
          ) : null}
          <section className="hr-closing" aria-labelledby="closing-h">
            <div className="hr-container hr-closing-inner">
              <div>
                <h2 id="closing-h">Put your own first line on the score sheet.</h2>
                <p>Paste an opening, note what the rubric flags, rewrite it in your voice, and score it again. Your draft stays yours.</p>
              </div>
              <Link href="/" className="hr-btn hr-btn-primary">Open the free essay grader</Link>
            </div>
          </section>
        </main>
        <SiteFooter config={config} />
      </div>
    </>
  );
}
