import "server-only";

const BASE_URL = process.env.PAYSTACK_BASE_URL ?? "https://api.paystack.co";
const SECRET = process.env.PAYSTACK_SECRET_KEY!;

type InitializePayload = {
  email: string;
  amount: number; // kobo
  callback_url: string;
  reference?: string;
  metadata?: Record<string, any>;
  currency?: string; // NGN
};

export async function initializeTransaction(payload: InitializePayload) {
  const res = await fetch(`${BASE_URL}/transaction/initialize`, {
    method: "POST",
    headers: { Authorization: `Bearer ${SECRET}`, "Content-Type": "application/json" },
    body: JSON.stringify({ currency: "NGN", ...payload }),
    cache: "no-store", next: { revalidate: 0 },
  });
  if (!res.ok) throw new Error(`Paystack initialize failed: ${res.status} ${await res.text()}`);
  return res.json();
}

export async function verifyTransaction(reference: string) {
  const res = await fetch(`${BASE_URL}/transaction/verify/${reference}`, {
    headers: { Authorization: `Bearer ${SECRET}` },
    cache: "no-store", next: { revalidate: 0 },
  });
  if (!res.ok) throw new Error(`Paystack verify failed: ${res.status} ${await res.text()}`);
  return res.json();
}
