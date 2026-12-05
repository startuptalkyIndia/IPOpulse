"use client";
// Connects the cookie banner to the consent-gated Plausible loader (our own server, pro.talkytools.com).
// - Loads ONLY after the visitor accepts analytics (the banner's own hasConsent), never before.
// - Never on admin, signed-in or one-time-token pages (see plausible-paths.ts), also not after in-app navigation:
//   a "plausible_ignore" flag is set while such a page is open, and the script is told the same list (data-exclude).
// - The loader checks consent once when it mounts, so it is remounted on the banner's "consent-updated" event; withdrawing
//   consent reloads the page (a loaded script cannot be unloaded).
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Analytics } from "@/lib/_shared/analytics/Analytics";
import { hasConsent } from "@/components/CookieConsent";
import { isPrivatePath, plausibleExclude } from "@/lib/plausible-paths";
import { analyticsConsent } from "@/lib/consent-control";

export function AnalyticsGate() {
  const [round, setRound] = useState(0);
  useEffect(() => {
    const onChange = () => {
      if (!analyticsConsent(hasConsent("analytics")) && document.getElementById("plausible-analytics")) {
        window.location.reload();
        return;
      }
      setRound((n) => n + 1);
    };
    window.addEventListener("consent-updated", onChange);
    return () => window.removeEventListener("consent-updated", onChange);
  }, []);
  const pathname = usePathname() ?? "";
  const onPrivate = isPrivatePath(pathname);
  useEffect(() => {
    try {
      // Only undo what we set ourselves: a person may have switched Plausible off for their own browser.
      if (onPrivate) {
        if (localStorage.getItem("plausible_ignore") !== "true") {
          localStorage.setItem("plausible_ignore", "true");
          sessionStorage.setItem("pl-ours", "1");
        }
      } else if (sessionStorage.getItem("pl-ours")) {
        localStorage.removeItem("plausible_ignore");
        sessionStorage.removeItem("pl-ours");
      }
    } catch {
      /* storage blocked: nothing to ignore */
    }
  }, [onPrivate]);
  return <Analytics key={round} hasConsent={() => !onPrivate && analyticsConsent(hasConsent("analytics"))} exclude={plausibleExclude()} />;
}

export default AnalyticsGate;
