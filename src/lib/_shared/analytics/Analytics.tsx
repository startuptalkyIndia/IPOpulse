"use client";
// Consent-gated analytics loader — the ONE fleet analytics standard (Plausible).
// Renders the tracker ONLY after the user consents to analytics AND a domain is configured.
// Privacy-friendly (no cookies, no PII); still gated behind analytics consent for DPDP hygiene.
// If NEXT_PUBLIC_PLAUSIBLE_DOMAIN is unset, this is a silent no-op (nothing loads) — never a lie.
//
// Wire once in the root layout:  <Analytics />   (pass hasConsent from your CookieConsent).
import { useEffect } from "react";

const DOMAIN = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN;
const SRC = process.env.NEXT_PUBLIC_PLAUSIBLE_SRC || "https://pro.talkytools.com/js/script.exclusions.js";

// Default consent reader — a standard localStorage `cookie-consent` JSON with { analytics: true }.
// Pass your own checker if your CookieConsent stores it differently.
function defaultHasConsent(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem("cookie-consent");
    if (!raw) return false;
    const c = JSON.parse(raw) as { analytics?: boolean };
    return c?.analytics === true;
  } catch {
    return false;
  }
}

// Vendored from SeizeLead (2026-11-13 patch, plausible-all-20261205): optional `exclude` -> Plausible data-exclude (needs script.exclusions.js).
// Default script address is our own Plausible (pro.talkytools.com), never plausible.io. Nothing loads before consent.
export function Analytics({ hasConsent = defaultHasConsent, exclude }: { hasConsent?: () => boolean; exclude?: string }) {
  useEffect(() => {
    if (!DOMAIN) return; // unconfigured → no-op
    if (!hasConsent()) return; // consent-gated
    if (document.getElementById("plausible-analytics")) return; // already loaded
    const s = document.createElement("script");
    s.id = "plausible-analytics";
    s.defer = true;
    s.setAttribute("data-domain", DOMAIN);
    if (exclude) s.setAttribute("data-exclude", exclude);
    s.src = SRC;
    document.head.appendChild(s);
  }, [hasConsent, exclude]);
  return null;
}

export default Analytics;
