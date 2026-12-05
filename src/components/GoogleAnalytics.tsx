"use client";
// GA4 (dormant: NEXT_PUBLIC_GA4_ID is not set in production). It used to be two raw <script> tags in layout.tsx that
// loaded as soon as an ID existed, with NO consent check. It is now gated like the BankTalky one: it loads only when an ID is set
// AND the visitor accepted analytics, and starts the moment they opt in (the banner's "consent-updated" event).
// Withdrawing consent stops it on the next page load.
import { useEffect, useState } from "react";
import Script from "next/script";
import { hasConsent } from "@/components/CookieConsent";
import { thirdPartyConsent } from "@/lib/consent-control";

export function GoogleAnalytics() {
  const gaId = process.env.NEXT_PUBLIC_GA4_ID;
  const [consented, setConsented] = useState(false);
  useEffect(() => {
    setConsented(thirdPartyConsent(hasConsent("analytics")));
    const onChange = () => setConsented(thirdPartyConsent(hasConsent("analytics")));
    window.addEventListener("consent-updated", onChange);
    return () => window.removeEventListener("consent-updated", onChange);
  }, []);
  if (!gaId || !consented) return null;
  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="afterInteractive" />
      <Script id="ga4-init" strategy="afterInteractive">
        {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId}',{anonymize_ip:true});`}
      </Script>
    </>
  );
}

export default GoogleAnalytics;
