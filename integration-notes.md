
# Integration Notes — Paystack + Next.js (App Router)

**Scope:** Booking checkout (consultation fee), Order checkout (shop), Paystack Standard Hosted Page, Verify API, Webhook signature validation, and idempotent server-side processing.  
**Stack:** Next.js (App Router) • TypeScript • Prisma • PostgreSQL • Auth.js • shadcn/ui • lucide-react

---

## 0) Environment Variables

```bash
# .env
NEXT_PUBLIC_SITE_URL=https://your-domain.com
PAYSTACK_SECRET_KEY=sk_live_xxx_or_sk_test_xxx
PAYSTACK_BASE_URL=https://api.paystack.co
PAYSTACK_CALLBACK_URL=${NEXT_PUBLIC_SITE_URL}/paystack/return   # Used in transaction/initialize
```

> **Note:** Never expose `PAYSTACK_SECRET_KEY` to the browser. All Paystack API calls must be server-side.

---

## 1) Paystack Server Helpers

Create a tiny server-side client in `lib/paystack.ts`:

```ts
// lib/paystack.ts
import "server-only";

const BASE_URL = process.env.PAYSTACK_BASE_URL ?? "https://api.paystack.co";
const SECRET = process.env.PAYSTACK_SECRET_KEY!;

type InitializePayload = {
  email: string;
  amount: number; // in kobo
  callback_url: string;
  reference?: string;
  metadata?: Record<string, any>;
  currency?: string; // default NGN
};

export async function initializeTransaction(payload: InitializePayload) {
  const res = await fetch(`${BASE_URL}/transaction/initialize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${SECRET}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      currency: "NGN",
      ...payload,
    }),
    // important for Vercel soft timeouts
    cache: "no-store",
    next: { revalidate: 0 },
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Paystack initialize failed: ${res.status} ${text}`);
  }
  return res.json();
}

export async function verifyTransaction(reference: string) {
  const res = await fetch(`${BASE_URL}/transaction/verify/${reference}`, {
    headers: { Authorization: `Bearer ${SECRET}` },
    cache: "no-store",
    next: { revalidate: 0 },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Paystack verify failed: ${res.status} ${text}`);
  }
  return res.json();
}
```

---

## 2) Booking Checkout (Consultation)

- **Amount:** ₦15,000 base + **7.5% VAT** → **₦16,125**. Paystack expects **kobo**, so `16125 * 100`.

Create `app/api/checkout/booking/route.ts`:

```ts
// app/api/checkout/booking/route.ts
import { NextRequest, NextResponse } from "next/server";
import { initializeTransaction } from "@/lib/paystack";

export const runtime = "nodejs";

type Body = {
  startISO: string; // e.g., "2025-09-01T09:00:00+01:00"
  endISO: string;
  name: string;
  email: string;
  phone?: string;
};

const VAT = 0.075;
const BASE_FEE = 15000;

export async function POST(req: NextRequest) {
  const body = (await req.json()) as Body;
  const { startISO, endISO, name, email, phone } = body;

  // Compute total
  const total = Math.round(BASE_FEE * (1 + VAT)); // 16125
  const amountKobo = total * 100;

  // Prepare return url with context
  const callback_url = `${process.env.NEXT_PUBLIC_SITE_URL}/paystack/return?kind=booking`;

  // You may generate a deterministic reference and store pre-intent metadata if desired
  const reference = `BOOK_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const init = await initializeTransaction({
    email,
    amount: amountKobo,
    callback_url,
    reference,
    metadata: {
      kind: "booking",
      startISO,
      endISO,
      name,
      email,
      phone,
    },
  });

  // Paystack returns data.authorization_url
  return NextResponse.json({ authorization_url: init.data.authorization_url, reference });
}
```

### Return URL — Verify on Redirect (Immediate UX)

Create `app/paystack/return/route.ts` to verify the reference for immediate feedback (you may instead handle this in a page route and call an API route).

```ts
// app/paystack/return/route.ts
import { NextRequest, NextResponse } from "next/server";
import { verifyTransaction } from "@/lib/paystack";
import { prisma } from "@/lib/prisma"; // your Prisma client

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const reference = url.searchParams.get("reference");
  const kind = url.searchParams.get("kind") ?? "booking";

  if (!reference) {
    return NextResponse.redirect(`${process.env.NEXT_PUBLIC_SITE_URL}/payment/error?reason=missing_reference`);
  }

  // Verify immediately for user feedback
  const verify = await verifyTransaction(reference);
  const status: string | undefined = verify?.data?.status; // 'success'
  const metadata = verify?.data?.metadata ?? {};
  const amount = verify?.data?.amount; // kobo

  if (status !== "success") {
    return NextResponse.redirect(`${process.env.NEXT_PUBLIC_SITE_URL}/payment/failed?ref=${reference}`);
  }

  if (kind === "booking") {
    // Re-validate slot availability on server (example)
    const startISO = metadata.startISO as string;
    const endISO = metadata.endISO as string;

    // Simple conflict check example — you should use SERIALIZABLE tx or explicit locks
    const conflict = await prisma.booking.findFirst({
      where: { start: new Date(startISO) },
      select: { id: true },
    });

    if (!conflict) {
      // Create the booking as confirmed (idempotency: unique constraint on paymentRef or reference)
      await prisma.booking.create({
        data: {
          start: new Date(startISO),
          end: new Date(endISO),
          feeNGN: 15000,
          taxNGN: Math.round(15000 * 0.075),
          totalNGN: 16125,
          paymentRef: reference,
          status: "confirmed",
          guestEmail: verify.data.customer?.email || metadata.email,
          guestName: metadata.name,
        },
      });
      return NextResponse.redirect(`${process.env.NEXT_PUBLIC_SITE_URL}/booking/success?ref=${reference}`);
    } else {
      // Slot taken: log and show conflict message. Manual refund if needed.
      // You may persist a payment_conflict record here.
      return NextResponse.redirect(`${process.env.NEXT_PUBLIC_SITE_URL}/booking/conflict?ref=${reference}`);
    }
  }

  // Fallback for other kinds
  return NextResponse.redirect(`${process.env.NEXT_PUBLIC_SITE_URL}/payment/success?ref=${reference}`);
}
```

> **Tip:** Treat Verify-on-return as UX-only. The **webhook** remains the authoritative source of truth.

---

## 3) Webhook — HMAC SHA512 Validation

Create `app/api/paystack/webhook/route.ts`:

```ts
// app/api/paystack/webhook/route.ts
import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

function isValidSignature(rawBody: string, signature: string | null) {
  const secret = process.env.PAYSTACK_SECRET_KEY!;
  const hash = crypto.createHmac("sha512", secret).update(rawBody).digest("hex");
  return signature && crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(hash));
}

export async function POST(req: NextRequest) {
  // Read raw text BEFORE JSON parse to compute HMAC over exact body
  const raw = await req.text();
  const signature = req.headers.get("x-paystack-signature");

  if (!isValidSignature(raw, signature)) {
    return new NextResponse("Invalid signature", { status: 401 });
  }

  const event = JSON.parse(raw);
  const evt = event?.event; // e.g., "charge.success"

  if (evt === "charge.success") {
    const data = event.data;
    const reference: string = data.reference;
    const status: string = data.status; // "success"
    const metadata = data.metadata ?? {};
    const kind = metadata.kind ?? "order";

    // Idempotency: ensure we haven't processed this reference already
    const processed = await prisma.auditLog.findFirst({ where: { action: "paystack_processed", details: { path: ["reference"], equals: reference } } });
    if (processed) return NextResponse.json({ ok: true, idempotent: true });

    if (kind === "booking") {
      const startISO = metadata.startISO as string;
      const endISO = metadata.endISO as string;

      // Conflict check — use unique index on (start) or (paymentRef) to guarantee idempotency
      const existing = await prisma.booking.findFirst({ where: { paymentRef: reference } });
      if (!existing) {
        const conflict = await prisma.booking.findFirst({ where: { start: new Date(startISO) }, select: { id: true } });
        if (!conflict) {
          await prisma.booking.create({
            data: {
              start: new Date(startISO),
              end: new Date(endISO),
              feeNGN: 15000,
              taxNGN: Math.round(15000 * 0.075),
              totalNGN: 16125,
              paymentRef: reference,
              status: "confirmed",
              guestEmail: data.customer?.email || metadata.email,
              guestName: metadata.name,
            },
          });
        } else {
          // Persist conflict for staff to resolve (manual refund if needed)
          await prisma.auditLog.create({
            data: { action: "booking_conflict", details: { reference, startISO, endISO } },
          });
        }
      }
    } else if (kind === "order") {
      // Mark order paid and decrement inventory (must be atomic)
      const orderId = metadata.orderId as string;
      await prisma.$transaction(async (tx) => {
        const order = await tx.order.update({
          where: { id: orderId },
          data: { status: "paid", paymentRef: reference },
          select: { id: true },
        });
        // Example inventory decrement — for each order item
        const items = await tx.orderItem.findMany({ where: { orderId: order.id } });
        for (const it of items) {
          await tx.product.update({
            where: { id: it.productId },
            data: { stock: { decrement: it.qty } },
          });
        }
      });
    }

    // Mark processed
    await prisma.auditLog.create({ data: { action: "paystack_processed", details: { reference } } });
  }

  return NextResponse.json({ ok: true });
}
```

> **Important:** Use a **unique constraint** on `Booking.paymentRef` and/or `Booking.start` to guarantee idempotency and avoid double-creates.

---

## 4) Order Checkout (Shop)

Create `app/api/checkout/order/route.ts`:

```ts
// app/api/checkout/order/route.ts
import { NextRequest, NextResponse } from "next/server";
import { initializeTransaction } from "@/lib/paystack";
import { prisma } from "@/lib/prisma";

const VAT = 0.075;

export async function POST(req: NextRequest) {
  const { orderId, email } = await req.json();

  // Load order + items to compute tax; assume prices are tax-exclusive
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: true },
  });
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });

  const subtotal = order.items.reduce((sum, it) => sum + it.unitPriceNGN * it.qty, 0);
  const tax = Math.round(subtotal * VAT);
  const shipping = order.shippingNGN ?? 0;
  const total = subtotal + tax + shipping;
  const amountKobo = total * 100;

  const callback_url = `${process.env.NEXT_PUBLIC_SITE_URL}/paystack/return?kind=order`;
  const reference = `ORD_${orderId}_${Date.now()}`;

  const init = await initializeTransaction({
    email,
    amount: amountKobo,
    callback_url,
    reference,
    metadata: { kind: "order", orderId },
  });

  return NextResponse.json({ authorization_url: init.data.authorization_url, reference });
}
```

---

## 5) Prisma Hints (Idempotency & Constraints)

In your Prisma schema (illustrative only):

```prisma
model Booking {
  id          String   @id @default(cuid())
  start       DateTime
  end         DateTime
  feeNGN      Int
  taxNGN      Int
  totalNGN    Int
  paymentRef  String   @unique    // ensures one booking per Paystack reference
  status      String              // 'confirmed'
  guestEmail  String?
  guestName   String?
  createdAt   DateTime @default(now())

  @@index([start])                 // speed conflict lookups
  // Optionally enforce one booking per slot:
  // @@unique([start])
}

model AuditLog {
  id        String   @id @default(cuid())
  action    String
  details   Json
  createdAt DateTime @default(now())
}
```

---

## 6) Testing (Paystack Test Mode)

- Use **`sk_test_...`** secret key in `.env` and ensure Dashboard is in **Test Mode**.
- Use Paystack test card numbers (see docs) to simulate success/failure.
- Simulate webhooks via the Paystack dashboard (Events → Send Test).

---

## 7) Security Notes

- Validate **`x-paystack-signature`** (HMAC **SHA512**) **before** any DB mutation.
- Treat webhook handling as **idempotent** using unique constraints or an outbox/audit table.
- Never trust amounts from the client; compute totals server-side.
- Keep `PAYSTACK_SECRET_KEY` server-only; do not leak in client bundles.
- Log minimal PII; mask references in logs if sharing.

---

## 8) UX Copy (Suggested)

- **Booking Conflict:** “We received your payment, but the selected slot was just taken. Our team will contact you to reschedule or refund.”
- **Processing:** “We’re confirming your payment. This can take a moment for bank transfers.”
- **Success:** “Payment verified and your consultation is confirmed.”

---

## 9) Open Questions (Optional)

- Should we show tax-inclusive prices in the shop and consultation pages, or show tax at checkout only?
- Confirm exact invoice header requirements (TIN, clinic address, etc.).
