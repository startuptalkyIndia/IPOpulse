import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isLiveAdmin } from "@/lib/admin-live-guard";

export async function POST(request: Request) {
  if (!(await isLiveAdmin())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = await request.json().catch(() => ({}));
  const userId = String(body.userId ?? "");
  const banned = !!body.banned;
  if (!userId) return NextResponse.json({ error: "Missing userId" }, { status: 400 });
  await prisma.user.update({ where: { id: userId }, data: { banned } });
  return NextResponse.json({ ok: true });
}
