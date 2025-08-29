import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
export const runtime = "nodejs";
function isValidSignature(rawBody: string, signature: string | null) {
  const secret = process.env.PAYSTACK_SECRET_KEY!;
  const hash = crypto.createHmac("sha512", secret).update(rawBody).digest("hex");
  return !!signature && crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(hash));
}
export async function POST(req: NextRequest) {
  const raw = await req.text();
  const signature = req.headers.get("x-paystack-signature");
  if (!isValidSignature(raw, signature)) return new NextResponse("Invalid signature", { status: 401 });
  const event = JSON.parse(raw);
  const evt = event?.event;
  if (evt === "charge.success") {
    const data = event.data;
    const reference: string = data.reference;
    const metadata = data.metadata ?? {};
    const kind = metadata.kind ?? "order";
    const processed = await prisma.auditLog.findFirst({ where: { action: "paystack_processed", details: { path: ["reference"], equals: reference } } });
    if (processed) return NextResponse.json({ ok: true, idempotent: true });
    if (kind === "booking") {
      const startISO = metadata.startISO as string;
      const endISO = metadata.endISO as string;
      const existing = await prisma.booking.findFirst({ where: { paymentRef: reference } });
      if (!existing) {
        const conflict = await prisma.booking.findFirst({ where: { start: new Date(startISO) } });
        if (!conflict) {
          await prisma.booking.create({ data: { start: new Date(startISO), end: new Date(endISO), feeNGN: 15000, taxNGN: Math.round(15000 * 0.075), totalNGN: 16125, paymentRef: reference, status: "confirmed", guestEmail: data.customer?.email || metadata.email, guestName: metadata.name } });
        } else {
          await prisma.auditLog.create({ data: { action: "booking_conflict", details: { reference, startISO, endISO } } });
        }
      }
    } else if (kind === "order") {
      const orderId = metadata.orderId as string;
      await prisma.$transaction(async (tx) => {
        const order = await tx.order.update({ where: { id: orderId }, data: { status: "paid", paymentRef: reference }, select: { id: true } });
        const items = await tx.orderItem.findMany({ where: { orderId: order.id } });
        for (const it of items) await tx.product.update({ where: { id: it.productId }, data: { stock: { decrement: it.qty } } });
      });
    }
    await prisma.auditLog.create({ data: { action: "paystack_processed", details: { reference } } });
  }
  return NextResponse.json({ ok: true });
}
