"use client";
// Footer link that re-opens the cookie banner so analytics consent can be changed or withdrawn at any time.
import { openConsentSettings } from "@/components/CookieConsent";
import { CONSENT_GATE_ENABLED } from "@/lib/consent-control";

export function CookieSettingsLink({ className }: { className?: string }) {
  if (!CONSENT_GATE_ENABLED) return null; // gate off: no popup, so no link to reopen it
  return (
    <button type="button" onClick={() => openConsentSettings()} className={className}>
      Cookie settings
    </button>
  );
}

export default CookieSettingsLink;
