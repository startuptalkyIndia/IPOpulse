import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isLiveAdmin } from "@/lib/admin-live-guard";

export async function POST(request: Request) {
  if (!(await isLiveAdmin())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = await request.json().catch(() => ({}));
  const advisorId = Number(body.advisorId);
  const status = String(body.status ?? "");
  if (!Number.isFinite(advisorId) || !["pending", "approved", "rejected", "suspended"].includes(status)) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }
  await prisma.advisor.update({
    where: { id: advisorId },
    data: {
      status,
      approvedAt: status === "approved" ? new Date() : undefined,
    },
  });
  return NextResponse.json({ ok: true });
}
