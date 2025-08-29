import { NextRequest, NextResponse } from "next/server";
import { verifyTransaction } from "@/lib/paystack";
import { prisma } from "@/lib/prisma";
export const runtime = "nodejs";
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const reference = url.searchParams.get("reference");
  const kind = url.searchParams.get("kind") ?? "booking";
  if (!reference) return NextResponse.redirect(`${process.env.NEXT_PUBLIC_SITE_URL}/payment/error?reason=missing_reference`);
  const verify = await verifyTransaction(reference);
  const status: string | undefined = verify?.data?.status;
  if (status !== "success") return NextResponse.redirect(`${process.env.NEXT_PUBLIC_SITE_URL}/payment/failed?ref=${reference}`);
  if (kind === "booking") {
    const metadata = verify?.data?.metadata ?? {};
    const startISO = metadata.startISO as string;
    const endISO = metadata.endISO as string;
    const conflict = await prisma.booking.findFirst({ where: { start: new Date(startISO) } });
    if (!conflict) {
      await prisma.booking.create({ data: { start: new Date(startISO), end: new Date(endISO), feeNGN: 15000, taxNGN: Math.round(15000 * 0.075), totalNGN: 16125, paymentRef: reference, status: "confirmed", guestEmail: verify.data.customer?.email || metadata.email, guestName: metadata.name } });
      return NextResponse.redirect(`${process.env.NEXT_PUBLIC_SITE_URL}/booking/success?ref=${reference}`);
    } else {
      return NextResponse.redirect(`${process.env.NEXT_PUBLIC_SITE_URL}/booking/conflict?ref=${reference}`);
    }
  }
  return NextResponse.redirect(`${process.env.NEXT_PUBLIC_SITE_URL}/payment/success?ref=${reference}`);
}
