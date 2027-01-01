"use client";
// /contact/ — the form is this page's tool, so it sits right under the title
// band. It posts to the site's Worker (/api/_site/contact), keeps the message
// in the box on any failure, and reports every state in the live region below
// the button.
import { useState } from "react";
import type { FormEvent } from "react";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { RichText } from "./rich-text";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageContent, PageSection } from "@/lib/content";
import type { Route, SiteConfig } from "@/lib/site-config";

type Status = "idle" | "sending" | "ok" | "invalid" | "error" | "ratelimited";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function ContactPage({
  route,
  content,
  config,
}: {
  route: Route;
  content: PageContent;
  config: SiteConfig;
}) {
  const s = uiStringsFor("en");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<Status>("idle");

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!EMAIL_RE.test(email.trim()) || message.trim().length < 2) {
      setStatus("invalid");
      return;
    }
    setStatus("sending");
    try {
      const res = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: email.trim(), message: message.trim() }),
      });
      if (res.status === 429) {
        setStatus("ratelimited");
        return;
      }
      if (!res.ok) {
        setStatus("error");
        return;
      }
      const data = (await res.json().catch(() => null)) as { ok?: boolean } | null;
      if (data?.ok) {
        setStatus("ok");
        setEmail("");
        setMessage("");
      } else {
        setStatus("error");
      }
    } catch {
      setStatus("error");
    }
  }

  const statusText =
    status === "ok"
      ? s.statusOk
      : status === "invalid"
        ? s.statusInvalid
        : status === "ratelimited"
          ? s.statusRateLimited
          : status === "error"
            ? s.statusError
            : "";

  const sections = content.sections ?? [];
  const whatToWrite = sections.find((sec) => sec.id === "what-to-write");
  const limits = sections.find((sec) => sec.id === "limits");

  return (
    <>
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <section className="page-hero contact-hero" aria-labelledby="contact-h1">
          <div className="ss-container">
            <h1 id="contact-h1">{content.h1}</h1>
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

        <section className="page-section">
          <div className="ss-container">
            <div className="card contact-card">
              <h2>{s.formTitle}</h2>
              <p className="form-intro">{s.formIntro}</p>
              <form className="contact-form" data-shipsite-contact onSubmit={send} noValidate>
                <div>
                  <label htmlFor="contact-email">{s.emailLabel}</label>
                  <input
                    id="contact-email"
                    name="email"
                    type="email"
                    className="control ss-field-control"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="contact-message">{s.messageLabel}</label>
                  <textarea
                    id="contact-message"
                    name="message"
                    className="control ss-field-control"
                    rows={7}
                    placeholder={s.messagePlaceholder}
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                  />
                </div>
                <button
                  type="submit"
                  className="ss-primary contact-send"
                  disabled={status === "sending"}
                >
                  {status === "sending" ? s.sendingButton : s.sendButton}
                </button>
                <p
                  className="contact-status"
                  data-shipsite-status
                  role="status"
                  data-ok={
                    status === "ok" ? "true" : status === "idle" ? undefined : "false"
                  }
                >
                  {statusText}
                </p>
                <p className="form-privacy">{s.formPrivacyNote}</p>
              </form>
            </div>
          </div>
        </section>

        {whatToWrite ? (
          <section className="page-section" id={whatToWrite.id}>
            <div className="ss-container">
              <h2>{whatToWrite.title}</h2>
              <RichText text={whatToWrite.body} className="section-lead" />
              <div className="cards">
                {whatToWrite.items?.map((item) => (
                  <article className="card" key={item.title}>
                    <h3>{item.title}</h3>
                    <RichText text={item.body} />
                  </article>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {limits ? (
          <section className="page-section" id={limits.id}>
            <div className="ss-container">
              <h2>{limits.title}</h2>
              <RichText text={limits.body} className="section-lead" />
            </div>
          </section>
        ) : null}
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
