/**
 * US ADR / cross-listing price updater.
 *
 * For each row in UsAdrlisting, fetches:
 *   - NSE price from our latest bhavcopy (already in DB)
 *   - ADR price from Yahoo Finance query API (open, no auth)
 *
 * Computes premium/discount = (ADR_price_inr - NSE_price) / NSE_price * 100
 *
 * Seeded manually (see scripts/seed-adrs.ts) since the universe of Indian
 * companies with US listings is small (~12 companies) and stable.
 */

import { prisma } from "@/lib/db";

interface YahooQuote {
  regularMarketPrice?: number;
}

export type AdrPriceResult =
  | { kind: "price"; price: number }
  | { kind: "gone" } // Yahoo says the symbol has no data (delisted/renamed): not a transient failure
  | { kind: "error"; reason: string };

export async function fetchAdrPrice(symbol: string): Promise<AdrPriceResult> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1d`;
    const resp = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; IPOpulse/1.0)" },
      signal: AbortSignal.timeout(10000),
    });
    // Parse the body first: a bare 404 from a proxy, CDN or block page must NOT read as "delisted".
    let data: { chart?: { result?: Array<{ meta?: YahooQuote }> | null; error?: { code?: string } | null } } | null = null;
    try {
      data = await resp.json();
    } catch {
      data = null;
    }
    const price = data?.chart?.result?.[0]?.meta?.regularMarketPrice;
    if (resp.ok && price) return { kind: "price", price };
    if (data?.chart?.error?.code === "Not Found") return { kind: "gone" };
    if (!resp.ok) return { kind: "error", reason: `HTTP ${resp.status}` };
    return { kind: "error", reason: "no price in response" };
  } catch (e) {
    return { kind: "error", reason: e instanceof Error ? e.message : "fetch failed" };
  }
}

async function fetchUsdInr(): Promise<number | null> {
  try {
    const resp = await fetch(
      "https://query1.finance.yahoo.com/v8/finance/chart/USDINR=X?interval=1d&range=1d",
      { headers: { "User-Agent": "Mozilla/5.0 (compatible; IPOpulse/1.0)" }, signal: AbortSignal.timeout(10000) }
    );
    const data = (await resp.json()) as { chart?: { result?: Array<{ meta?: YahooQuote }> } };
    return data.chart?.result?.[0]?.meta?.regularMarketPrice ?? null;
  } catch {
    return null;
  }
}

export async function updateUsAdrs(): Promise<{ rowsIn: number; rowsError?: number; notes?: string }> {
  const adrs = await prisma.usAdrlisting.findMany({ where: { active: true } });
  if (adrs.length === 0) return { rowsIn: 0, notes: "No ADR listings seeded yet." };

  const usdInr = await fetchUsdInr();
  if (!usdInr) return { rowsIn: 0, rowsError: adrs.length, notes: "USD/INR fetch failed." };

  // Latest bhavcopy date
  const latestBhav = await prisma.bhavcopyDaily.findFirst({ orderBy: { date: "desc" }, select: { date: true } });

  let updated = 0;
  let errors = 0;
  const gone: string[] = [];
  const failed: string[] = [];

  for (const adr of adrs) {
    try {
      const res = await fetchAdrPrice(adr.adrSymbol);
      if (res.kind === "gone") { gone.push(adr.adrSymbol); continue; }
      if (res.kind === "error") { errors++; failed.push(`${adr.adrSymbol} (${res.reason})`); continue; }
      const adrPriceUsd = res.price;

      const adrPriceInr = adrPriceUsd * usdInr;

      // Get NSE price from bhavcopy
      let nsePrice: number | null = null;
      if (adr.nseSymbol && latestBhav) {
        const co = await prisma.company.findFirst({ where: { nseSymbol: adr.nseSymbol }, select: { id: true } });
        if (co) {
          const bhav = await prisma.bhavcopyDaily.findFirst({
            where: { companyId: co.id, date: latestBhav.date },
            select: { close: true },
          });
          if (bhav) nsePrice = Number(bhav.close);
        }
      }

      // Ratio adjustment — ADR ratio stored as "1 ADR = N NSE shares"
      const ratioMatch = adr.ratio?.match(/(\d+\.?\d*)\s*NSE/i);
      const nseSharesToAdr = ratioMatch ? parseFloat(ratioMatch[1]) : 1;
      const nsePriceAdjusted = nsePrice ? nsePrice * nseSharesToAdr : null;

      const premiumPct =
        nsePriceAdjusted && adrPriceInr
          ? ((adrPriceInr - nsePriceAdjusted) / nsePriceAdjusted) * 100
          : null;

      await prisma.usAdrlisting.update({
        where: { id: adr.id },
        data: {
          adrPriceUsd,
          nsePrice: nsePrice,
          usdInrRate: usdInr,
          premiumPct,
          pricesAt: new Date(),
        },
      });
      updated++;
    } catch (e) {
      errors++;
      failed.push(`${adr.adrSymbol} (${e instanceof Error ? e.message : "update failed"})`);
    }
  }

  // If nothing updated and everything came back "gone", that is a Yahoo problem, not 12 delistings:
  // surface it as a failure so the run does not read as success with 0 rows.
  if (updated === 0 && gone.length > 0) errors += gone.length;

  return {
    rowsIn: updated,
    rowsError: errors,
    notes:
      `ADR prices: ${updated} updated at USD/INR ${usdInr?.toFixed(2)}.` +
      (gone.length ? ` ${gone.length} skipped, no data on Yahoo (delisted?): ${gone.join(", ")}. If really delisted, set active=false in us_adr_listings.` : "") +
      (failed.length ? ` Failed: ${failed.join("; ")}.` : ""),
  };
}
