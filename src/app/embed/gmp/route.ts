import { prisma } from "@/lib/db";
import { parseEmbedOptions } from "@/lib/embed-params";
import { renderGmpEmbed } from "@/lib/embed-render";

export const dynamic = "force-dynamic";

// A route handler (not a page) on purpose: pages inherit the root layout, which would put the
// site nav, ticker, footer, cookie banner and analytics inside other sites' iframes.
export async function GET(req: Request) {
  const opt = parseEmbedOptions(Object.fromEntries(new URL(req.url).searchParams));
  const ipos = await prisma.ipo.findMany({
    where: { status: { in: ["live", "upcoming"] }, ...(opt.type === "all" ? {} : { type: opt.type }) },
    orderBy: { closeDate: "asc" },
    take: opt.rows,
    include: { gmpEntries: { orderBy: { date: "desc" }, take: 1 } },
  });
  const html = renderGmpEmbed(
    ipos.map((i) => ({
      slug: i.slug,
      name: i.name,
      type: i.type,
      priceHigh: i.priceBandHigh ? Number(i.priceBandHigh) : null,
      gmp: i.gmpEntries[0]?.gmp ? Number(i.gmpEntries[0].gmp) : null,
      status: i.status,
    })),
    opt,
  );
  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=0, s-maxage=60" },
  });
}
