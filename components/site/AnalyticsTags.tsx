"use client";

// The owner's analytics tags, from lib/site-config.json (key analyticsTags,
// kept current by Shipsite). These ids are the site's public identifiers
// (owner-accounts.md), not secrets. Renders nothing: on the production build
// only, the effect appends each configured vendor's script to document.head,
// with the vendor's bootstrap written as ordinary code (never as script
// text). No-ops on preview builds, so preview traffic never counts.
import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

type AnalyticsTags = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag: (...args: unknown[]) => void;
    clarity: ((...args: unknown[]) => void) & { q?: unknown[] };
  }
}

function addScript(src: string, attrs: Record<string, string> = {}) {
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  for (const [name, value] of Object.entries(attrs)) script.setAttribute(name, value);
  document.head.appendChild(script);
}

export default function AnalyticsTags() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = (siteConfig as unknown as { analyticsTags?: AnalyticsTags }).analyticsTags;
    if (!tags) return;

    // GA4
    if (tags.ga4) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function gtag(...args: unknown[]) {
        window.dataLayer.push(args);
      };
      window.gtag("js", new Date());
      window.gtag("config", tags.ga4);
      addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
    }

    // Microsoft Clarity
    if (tags.clarity) {
      window.clarity =
        window.clarity ||
        function clarity(...args: unknown[]) {
          (window.clarity.q = window.clarity.q || []).push(args);
        };
      addScript(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
    }

    // Google Tag Manager
    if (tags.gtm) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      addScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`);
    }

    // Cloudflare Web Analytics
    if (tags.cloudflare) {
      addScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    // Plausible (the self-hosted src comes from the config, never written here)
    const plausibleSrc = tags.plausible?.src;
    if (plausibleSrc && tags.plausible?.domain) {
      try {
        if (new URL(plausibleSrc).protocol === "https:") {
          addScript(plausibleSrc, { "data-domain": tags.plausible.domain });
        }
      } catch {
        // An invalid src is skipped, never loaded.
      }
    }
  }, []);

  return null;
}
