"use client";

import { renderCopy } from "@/lib/copy";
import { uiStringsFor } from "@/lib/ui-strings";
import { useState } from "react";
import { siteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import SectionItems from "./SectionItems";

const config = siteConfig;

type Section = {
  id: string;
  title: string;
  body?: string;
  items?: (string | { title: string; body?: string })[];
};

export default function ContactPage({ content }: { content: Record<string, unknown> }) {
  const sections = (content.sections ?? []) as Section[];
  const faq = (content.faq ?? []) as { question: string; answer: string }[];
  const hero = content as { h1?: string; title?: string; description?: string; heroText?: string };
  const [status, setStatus] = useState<{ kind: "ok" | "error" | "busy"; text: string } | null>(null);
  const s = uiStringsFor();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setStatus({ kind: "busy", text: s.contactSending });
    try {
      const res = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          path: window.location.pathname,
          name: String(data.get("name") ?? ""),
          email: String(data.get("email") ?? ""),
          subject: String(data.get("subject") ?? ""),
          message: String(data.get("message") ?? ""),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; ok?: boolean };
      if (!res.ok || body.error) {
        setStatus({ kind: "error", text: body.error || s.contactError });
        return;
      }
      setStatus({ kind: "ok", text: s.contactSent });
      form.reset();
    } catch {
      setStatus({ kind: "error", text: s.contactError });
    }
  }

  return (
    <div className="jt-page">
      <SiteHeader config={config} />
      <main id="jt-main">
        <section className="jt-hero jt-hero-plain">
          <div className="jt-shell">
            <h1>{hero.h1 ?? hero.title}</h1>
            {hero.heroText ? <p className="jt-hero-lede">{renderCopy(hero.heroText)}</p> : null}
          </div>
        </section>

        <div className="jt-shell jt-contact">
          <form
            className="jt-form jt-contact-form"
            data-shipsite-contact=""
            onSubmit={onSubmit}
            aria-labelledby="contact-form-title"
          >
            <h2 id="contact-form-title" className="jt-form-title">
              Send a message
            </h2>
            <p className="jt-form-lede">
              Include your plan and the email on your receipt if your question is about Pro.
            </p>

            <div className="jt-field">
              <label htmlFor="contact-name">Name</label>
              <input id="contact-name" name="name" type="text" autoComplete="name" />
            </div>
            <div className="jt-field">
              <label htmlFor="contact-email">Email for the reply</label>
              <input id="contact-email" name="email" type="email" autoComplete="email" required />
            </div>
            <div className="jt-field jt-field-wide">
              <label htmlFor="contact-subject">Subject</label>
              <input id="contact-subject" name="subject" type="text" />
            </div>
            <div className="jt-field jt-field-wide">
              <label htmlFor="contact-message">Message</label>
              <textarea
                id="contact-message"
                name="message"
                required
                placeholder="What happened, and what you expected instead."
              />
            </div>
            <div className="jt-form-actions">
              <button type="submit" className="jt-btn jt-btn-primary" aria-busy={status?.kind === "busy"}>
                Send message
              </button>
              <p
                className={"jt-status jt-contact-status" + (status?.kind === "error" ? " jt-status-error" : status?.kind === "ok" ? " jt-status-ok" : "")}
                data-shipsite-status=""
                role="status"
                aria-live="polite"
                data-kind={status ? status.kind : undefined}
              >
                {status?.text ?? ""}
              </p>
            </div>
          </form>

          <section className="jt-contact-side" aria-labelledby="contact-facts-title" id="faq">
            <h2 id="contact-facts-title" className="jt-side-title">
              What to expect
            </h2>
            <ul className="jt-list">
              <li>Reply to the email address you leave above.</li>
              <li>Replies within two working days.</li>
              <li>
                Prefer email? Write to{" "}
                <a className="jt-link" href="mailto:support@job-application-tracker.net">
                  support@job-application-tracker.net
                </a>
                .
              </li>
              <li>
                Pro billing questions: include your plan and the email on your receipt. See the{" "}
                <a className="jt-link" href="/refund/">
                  refund policy
                </a>{" "}
                for returns.
              </li>
            </ul>
          </section>
        </div>

        <div className="jt-shell">
          {sections.map((sec) => (
            <section
              key={sec.id}
              id={sec.id}
              className="jt-section"
              aria-labelledby={`${sec.id}-title`}
            >
              <h2 id={`${sec.id}-title`}>{sec.title}</h2>
              {sec.body
                ? sec.body.split("\n\n").map((p, i) => (
                    <p key={i} className="jt-prose">
                      {renderCopy(p)}
                    </p>
                  ))
                : null}
              {sec.items?.length ? <SectionItems items={sec.items} /> : null}
            </section>
          ))}

          {faq.length ? (
            <section className="jt-section" id="faq" aria-labelledby="faq-title">
              <h2 id="faq-title">Questions</h2>
              <div className="jt-faq">
                {faq.map((f) => (
                  <details key={f.question}>
                    <summary>{f.question}</summary>
                    <p>{renderCopy(f.answer)}</p>
                  </details>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </main>
      <SiteFooter config={config} />
    </div>
  );
}
