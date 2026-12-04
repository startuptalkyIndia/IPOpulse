"use client";
// Footer link that re-opens the cookie banner so analytics consent can be changed or withdrawn at any time.
import { openConsentSettings } from "@/components/CookieConsent";

export function CookieSettingsLink({ className }: { className?: string }) {
  return (
    <button type="button" onClick={() => openConsentSettings()} className={className}>
      Cookie settings
    </button>
  );
}

export default CookieSettingsLink;
