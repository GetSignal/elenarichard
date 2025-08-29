import { NextRequest, NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { getServerSession } from "next-auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET() {
  const session = await getServerSession(authOptions as any);
  if (!session?.user) return NextResponse.json({ items: {} });
  const cart = await prisma.cart.findUnique({ where: { userId: (session.user as any).id } });
  return NextResponse.json({ items: cart?.items ?? {} });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions as any);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  const items = body?.items ?? {};
  await prisma.cart.upsert({
    where: { userId: (session.user as any).id },
    create: { userId: (session.user as any).id, items },
    update: { items },
  });
  return NextResponse.json({ ok: true });
}
