// The four policy documents (privacy, terms, cookies, refund) share one
// reading layout: an ultramarine title band like the home stage, then the
// document set on white paper — section headings in the display face, items
// as numbered rubric rows. Each route keeps its own thin wrapper file so the
// registry maps one component per page.
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { RichText } from "./rich-text";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageContent, PageSection } from "@/lib/content";
import type { Route, SiteConfig } from "@/lib/site-config";

function DocumentSection({ section }: { section: PageSection }) {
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

export function PolicyDocument({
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
  return (
    <>
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <section className="page-hero doc-hero" aria-labelledby="doc-h1">
          <div className="ss-container">
            <h1 id="doc-h1">{content.h1}</h1>
            <RichText text={content.heroText} className="lede" />
            {content.ctas?.length ? (
              <div className="stage-ctas">
                {content.ctas.map((cta) => (
                  <a
                    key={`${cta.href}-${cta.label}`}
                    href={cta.href}
                    className={cta.primary ? "ss-primary" : "stage-ghost-link"}
                  >
                    {cta.label}
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        </section>
        {sections.map((section) => (
          <DocumentSection key={section.id} section={section} />
        ))}
        <section className="page-section doc-tail">
          <div className="ss-container">
            <p>{s.planContactLine}</p>
            {content.updatedAt ? (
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
            ) : null}
          </div>
        </section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
