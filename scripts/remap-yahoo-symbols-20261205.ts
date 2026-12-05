/**
 * One-off data fix: 8 companies whose NSE symbol changed (renamed companies), so Yahoo no longer serves
 * `<old symbol>.NS` and `yahoo_fundamentals` reports them as "not served by Yahoo (need remap)" every run
 * (first seen 2026-11-17, still failing 2026-12-04). The company master already carries the NEW name but
 * keeps the OLD nse_symbol, so the fix is the existing `yahoo_symbol` override column (already used for
 * TATAMOTORS -> TMPV and ZOMATO -> ETERNAL). nse_symbol is left alone: other jobs key on it.
 *
 * Verified 2026-12-05 against Yahoo's chart endpoint: each new ticker returns a live price and the same
 * company name as our master.
 *
 * Safety:
 *  - dry run by default; writes only with --apply
 *  - skips (and says so) when the company name no longer matches what was verified, or when a
 *    yahoo_symbol is already set (never overwrites a human's choice)
 *  - idempotent: a second --apply changes nothing
 *  - rollback: UPDATE companies SET yahoo_symbol = NULL WHERE nse_symbol IN (<the 8 old symbols below>);
 *
 * Run: docker exec ipopulse-ipopulse-1 npx tsx scripts/remap-yahoo-symbols-20261205.ts          (dry run)
 *      docker exec ipopulse-ipopulse-1 npx tsx scripts/remap-yahoo-symbols-20261205.ts --apply
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// old NSE symbol (what our master has) -> Yahoo base ticker (the job appends ".NS"), expected master name.
const REMAP: Array<{ nse: string; yahoo: string; name: string }> = [
  { nse: "AMIRCHAND", yahoo: "AEROPLANE", name: "Amir Chand Jagdish Kumar (Exports) Limited" },
  { nse: "ASHIKA", yahoo: "ASHIKAG", name: "Ashika Global Securities Limited" },
  { nse: "GUJGASLTD", yahoo: "GUJENERGY", name: "GUJARAT ENERGY LIMITED" },
  { nse: "LYPSAGEMS", yahoo: "AURUS", name: "AURUS GEM CORPORATION LIMITED" },
  { nse: "MANBRO", yahoo: "KDGREEN", name: "KD Green Industries Limited" },
  { nse: "MIRCELECTR", yahoo: "ONIDA", name: "Onida Electronics Limited" },
  { nse: "SANGINITA", yahoo: "AGASTYAEN", name: "Agastya Energy and Infrastructure Limited" },
  { nse: "SILLYMONKS", yahoo: "CRESTO", name: "CRESTO TECHNO LIMITED" },
];

async function main() {
  const apply = process.argv.includes("--apply");
  console.log(apply ? "APPLY mode" : "DRY RUN (add --apply to write)");
  let changed = 0;
  for (const r of REMAP) {
    const rows = await prisma.company.findMany({
      where: { nseSymbol: r.nse },
      select: { id: true, name: true, yahooSymbol: true },
    });
    if (rows.length !== 1) {
      console.log(`SKIP  ${r.nse}: expected exactly 1 company, found ${rows.length}`);
      continue;
    }
    const c = rows[0];
    if (c.name.trim().toLowerCase() !== r.name.toLowerCase()) {
      console.log(`SKIP  ${r.nse}: name is now "${c.name}", verified for "${r.name}" - re-check by hand`);
      continue;
    }
    if (c.yahooSymbol) {
      console.log(`SKIP  ${r.nse}: yahoo_symbol already ${c.yahooSymbol}`);
      continue;
    }
    console.log(`${apply ? "SET   " : "WOULD "} ${r.nse} (#${c.id}) -> yahoo_symbol ${r.yahoo}`);
    if (apply) {
      await prisma.company.update({ where: { id: c.id }, data: { yahooSymbol: r.yahoo } });
      changed++;
    }
  }
  console.log(apply ? `Done. ${changed} updated.` : "Dry run only, nothing written.");
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
