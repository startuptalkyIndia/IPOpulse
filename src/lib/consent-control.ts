// TEMPORARY SWITCH (founder 2026-12-05: "stop consent gate for all products until I ask"). ONE obvious switch per product.
//   false = no cookie popup, no "Cookie settings" link; our own cookieless Plausible (pro.talkytools.com) loads for visitors on
//           public pages without a click. Anything that needs consent (Google Analytics, pixels, heatmaps) stays OFF.
//   true  = today's behaviour exactly: banner shown, analytics only after Accept.
// Private pages (admin, signed-in, token pages) stay excluded either way (plausible-paths.ts).
export const CONSENT_GATE_ENABLED = false;

/** Our own cookieless Plausible: with the gate off everyone counts (public pages only); with it on, only a real Accept counts. */
export function analyticsConsentWith(gateEnabled: boolean, realConsent: boolean): boolean {
  return !gateEnabled || realConsent;
}
export function analyticsConsent(realConsent: boolean): boolean {
  return analyticsConsentWith(CONSENT_GATE_ENABLED, realConsent);
}

/** Anything that sets cookies or talks to a third party (GA4, pixels, heatmaps): needs the gate ON and a real Accept. Fail closed. */
export function thirdPartyConsentWith(gateEnabled: boolean, realConsent: boolean): boolean {
  return gateEnabled && realConsent;
}
export function thirdPartyConsent(realConsent: boolean): boolean {
  return thirdPartyConsentWith(CONSENT_GATE_ENABLED, realConsent);
}
