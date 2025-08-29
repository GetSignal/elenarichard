import { NextRequest, NextResponse } from "next/server";
import { initializeTransaction } from "@/lib/paystack";
export const runtime = "nodejs";
type Body = { startISO: string; endISO: string; name: string; email: string; phone?: string; };
const VAT = 0.075; const BASE_FEE = 15000;
export async function POST(req: NextRequest) {
  const body = (await req.json()) as Body;
  const { startISO, endISO, name, email, phone } = body;
  const total = Math.round(BASE_FEE * (1 + VAT)); // 16125
  const amountKobo = total * 100;
  const callback_url = `${process.env.NEXT_PUBLIC_SITE_URL}/paystack/return?kind=booking`;
  const reference = `BOOK_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const init = await initializeTransaction({ email, amount: amountKobo, callback_url, reference, metadata: { kind: "booking", startISO, endISO, name, email, phone } });
  return NextResponse.json({ authorization_url: init.data.authorization_url, reference });
}
