"use client";

import { useEffect } from "react";

type Entry = { price: string; period: string; terms: string; id?: string };

/** Wires the pricing page's monthly/annual toggle: buttons carry data-billing,
 * price cells data-price / data-price-period / data-terms (keyed by tier id),
 * checkout links data-product, offer markers data-shipsite-offer. */
export function BillingSwitch({
  table,
  defaultFreq = "monthly",
}: {
  table: Record<string, Record<string, Entry>>;
  defaultFreq?: string;
}) {
  useEffect(() => {
    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-billing]"));
    if (!buttons.length) return;

    const set = (freq: string) => {
      const wrap = document.querySelector<HTMLElement>(".jt-pricing");
      if (wrap) wrap.setAttribute("data-mode", freq);
      buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.billing === freq)));
      document.querySelectorAll("[data-price]").forEach((el) => {
        const e = table[el.getAttribute("data-price") ?? ""]?.[freq];
        if (e) el.textContent = e.price;
      });
      document.querySelectorAll("[data-price-period]").forEach((el) => {
        const e = table[el.getAttribute("data-price-period") ?? ""]?.[freq];
        if (e) el.textContent = e.period;
      });
      document.querySelectorAll("[data-terms]").forEach((el) => {
        const e = table[el.getAttribute("data-terms") ?? ""]?.[freq];
        if (e) el.textContent = e.terms;
      });
      document.querySelectorAll<HTMLAnchorElement>("[data-product]").forEach((el) => {
        const e = table[el.getAttribute("data-product") ?? ""]?.[freq];
        if (e?.id) el.setAttribute("href", "/api/pay/checkout?plan=" + e.id);
      });
      document.querySelectorAll("[data-shipsite-offer]").forEach((el) => {
        const e = table[el.getAttribute("data-shipsite-offer") ?? ""]?.[freq];
        if (e?.id) el.setAttribute("data-shipsite-offer", e.id);
      });
    };

    const handler = (ev: Event) => set((ev.currentTarget as HTMLElement).dataset.billing ?? defaultFreq);
    buttons.forEach((b) => b.addEventListener("click", handler));
    set(defaultFreq);
    return () => buttons.forEach((b) => b.removeEventListener("click", handler));
  }, [table, defaultFreq]);

  return null;
}
