import { NextRequest, NextResponse } from "next/server";
import { initializeTransaction } from "@/lib/paystack";
import { prisma } from "@/lib/prisma";
const VAT = 0.075;
export const runtime = "nodejs";
export async function POST(req: NextRequest) {
  const { orderId, email } = await req.json();
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  const subtotal = order.items.reduce((sum, it) => sum + it.unitPriceNGN * it.qty, 0);
  const tax = Math.round(subtotal * VAT);
  const shipping = order.shippingNGN ?? 0;
  const total = subtotal + tax + shipping;
  const amountKobo = total * 100;
  const callback_url = `${process.env.NEXT_PUBLIC_SITE_URL}/paystack/return?kind=order`;
  const reference = `ORD_${orderId}_${Date.now()}`;
  const init = await initializeTransaction({ email, amount: amountKobo, callback_url, reference, metadata: { kind: "order", orderId } });
  return NextResponse.json({ authorization_url: init.data.authorization_url, reference });
}
