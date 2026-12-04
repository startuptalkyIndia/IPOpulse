import { prisma } from "@/lib/db";
import { parseEmbedOptions } from "@/lib/embed-params";
import { renderSubscriptionEmbed } from "@/lib/embed-render";

export const dynamic = "force-dynamic";

const num = (v: unknown) => (v == null ? null : Number(v));

// Route handler (no root layout), same reasons as /embed/gmp.
export async function GET(req: Request) {
  const opt = parseEmbedOptions(Object.fromEntries(new URL(req.url).searchParams));
  const ipos = await prisma.ipo.findMany({
    where: { status: "live", ...(opt.type === "all" ? {} : { type: opt.type }) },
    orderBy: { closeDate: "asc" },
    take: opt.rows,
    include: { subscriptions: { orderBy: { capturedAt: "desc" }, take: 1 } },
  });
  const html = renderSubscriptionEmbed(
    ipos.map((i) => {
      const s = i.subscriptions[0];
      return {
        slug: i.slug,
        name: i.name,
        type: i.type,
        retailX: num(s?.retailX),
        // Combined NII/HNI figure only; the two NII sub-bands cannot be averaged into it.
        niiX: num(s?.hniX),
        qibX: num(s?.qibX),
        totalX: num(s?.totalX),
        capturedAt: s?.capturedAt ?? null,
      };
    }),
    opt,
  );
  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=0, s-maxage=60" },
  });
}
