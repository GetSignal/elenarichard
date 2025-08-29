import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
export const runtime = "nodejs";
type Item = { productId: string; qty: number };
export async function POST(req: NextRequest) {
  const { email, items } = await req.json() as { email: string; items: Item[] };
  if (!email || !Array.isArray(items) || items.length === 0) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
  const products = await prisma.product.findMany({ where: { id: { in: items.map(i => i.productId) } } });
  const map = new Map(products.map(p => [p.id, p]));
  const orderItems = items.map(i => {
    const p = map.get(i.productId);
    if (!p) throw new Error("Product not found");
    const unit = p.priceNGN;
    const line = unit * i.qty;
    const tax = Math.round(line * 0.075);
    return { productId: i.productId, qty: i.qty, unitPriceNGN: unit, lineTaxNGN: tax, lineTotalNGN: line + tax };
  });
  const subtotal = orderItems.reduce((s, it) => s + it.unitPriceNGN * it.qty, 0);
  const tax = Math.round(subtotal * 0.075);
  const total = subtotal + tax;
  const user = await prisma.user.upsert({ where: { email }, update: {}, create: { email } });
  const order = await prisma.order.create({
    data: { userId: user.id, subtotalNGN: subtotal, taxNGN: tax, totalNGN: total, items: { create: orderItems } },
    select: { id: true }
  });
  return NextResponse.json({ orderId: order.id });
}
