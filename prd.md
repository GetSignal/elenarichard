
# Aesthetic Clinic Web App — Product Requirements Document (PRD)
**Stack:** Next.js (App Router) • TypeScript • shadcn/ui • lucide-react • TailwindCSS • Prisma • PostgreSQL • Auth.js (Google & Apple) • Paystack (Standard Hosted Page)

**Version:** v1.0 — aligned to owner responses on 2025‑08‑29 (Africa/Lagos)  
**Owner:** TBD  
**Stakeholders:** Clinic Owner, Reception, Patients/Clients, Public Shoppers, Engineering

---

## 1) Executive Summary
We are building a highly responsive website for an aesthetic clinic. It supports:
- **Online appointment bookings** for a **30‑minute consultation** between **09:00–17:00 (Mon–Sat)**.
- **Mandatory, one‑time non‑refundable consultation fee of ₦15,000** paid **before** an appointment is confirmed.
- A public **shop** where **anyone** can purchase equipment/supplies with cart and checkout via **Paystack Standard Hosted Page** (payment types: **card** and **bank transfer**).
- **Auth** via **Google** and **Apple** (no email/password). Guests may book appointments; checkout for shop requires auth (to preserve order history).
- **Simple user dashboard** with **booking history** (for logged‑in users) and **shopping history**.
- **Shipping is handled manually** by clinic staff. **Refunds are processed manually** by staff. **Tax/VAT 7.5%** applies to **all** payments (consultation + merchandise).

> Note on “verification” (from Q): Payment verification means **confirming a Paystack transaction** using **webhook signature (HMAC)** and optionally a **server‑side REST transaction verify** call before we mark anything as paid/confirmed.

---

## 2) In‑Scope Goals (v1)
- Allow patients/guests to **book a consultation** in available slots and **pay upfront ₦15,000**; only **confirmed** status is used.
- Allow the public to **browse products**, manage **cart**, and **checkout** via Paystack.
- Maintain **user accounts** (Google/Apple) for returning users to view **shopping** and **booking** history.
- Provide a **minimal owner console** (Super Admin only) to manage services (Consultation), slots configuration, products, stock, and orders. (Granular admin roles deferred to Phase 2.)
- Achieve **mobile‑first performance** and basic **accessibility**.

### Out of Scope (v1)
- Virtual consultations; complex medical/EHR features.
- Automated shipping carriers, real‑time rates, or logistics integrations.
- Automated refunds; automated reschedule/cancel flows.
- Multi‑location, split payments, and sub‑accounts.

---

## 3) Assumptions & Constraints
- **Timezone:** Africa/Lagos; **Currency:** NGN; **Tax:** 7.5% VAT applied to all payments.
- Booking inventory is a single clinic calendar with **30‑minute** slots.
- **No intermediate statuses** for bookings: an appointment exists **only after** successful payment; otherwise no record.
- **Reschedule/Cancellation:** handled **manually** by staff outside the app (email/phone); app shows policy text.
- **Payments:** via Paystack **Standard Hosted Page**; methods limited to **card** and **bank transfer** as enabled in merchant account.
- **Offline payments disabled** (appointments cannot be booked until Paystack payment succeeds).

---

## 4) Personas
- **Patient/Client (guest or logged‑in)**: books consultation; can log in later to see history.
- **Shopper (public)**: browses, adds to cart, signs in with Google/Apple to checkout and see order history.
- **Clinic Owner (Super Admin)**: manages products, inventory, orders; configures booking hours; views KPIs.

---

## 5) Functional Requirements

### 5.1 Public Marketing Pages
- Home, About, Services (Consultation focus), Contact, Policies (Privacy/Terms/Refunds), FAQ.
- Optional: Before/After gallery and Blog moved to **Phase 2**.

### 5.2 Authentication & Accounts
- **Auth providers:** Google & Apple (Auth.js). No email/password.
- Users may **book as guests**; if they authenticate, bookings appear in their history (matched by email).
- For **shop checkout**, users must **sign in** so orders are tied to an account.

### 5.3 Booking (Consultation Only in v1)
- **Availability:** 09:00–17:00, **Mon–Sat**, **30‑min** slots (16 slots/day).
- **Flow:** Select date/time → enter basic details (name, email, phone) → redirect to **Paystack Standard Page** for **₦15,000 + 7.5% VAT** → On success (webhook), system **creates booking** as **confirmed** and emails confirmation.
- **No other booking status** is persisted.
- **Edge cases:** If two users attempt the same slot concurrently, the first webhook to arrive that successfully passes verification wins the slot. The second user is shown a “slot unavailable” message after redirect; staff follow‑up or manual refund as needed.
- **Reschedule/Cancel:** Manual only—page displays instructions and contact details.

### 5.4 Shop & Cart
- **Catalog:** publicly visible categories, products, images, price (includes tax handling below).
- **Cart:** add/update/remove items; persist for signed‑in users; local storage for guests (but checkout requires sign‑in).
- **Checkout:** Paystack Standard Page; order confirmation on webhook success.
- **Shipping:** captured address in checkout; **manual fulfillment** by staff (enter tracking note/number manually if any).

### 5.5 Payments, Tax, and Refunds
- **Gateway:** Paystack Standard Hosted Page.
- **Methods:** card and bank transfer (as enabled in merchant dashboard).
- **Verification (per Paystack docs):**
- After redirect/return, call **`GET /transaction/verify/{reference}`** from your **server** to confirm status.  
- Configure a **webhook** URL; Paystack sends events with **`x-paystack-signature`** (an **HMAC SHA512** of the raw request body using your **secret key**). **Validate this header** before processing.  
- Use webhook as the authoritative source for asynchronous updates; use the Verify API on the return URL to give users immediate feedback; make processing **idempotent** by reference.
- **VAT:** 7.5% applied to consultation fee and merchandise. Line‑item tax shown at checkout and on invoices.
- **Refunds:** **Manual only** by staff (documented process).

### 5.6 User Dashboards
- **Orders:** list with statuses (e.g., paid, fulfilled, delivered), totals, invoice download (PDF).
- **Bookings:** list of confirmed consultations with date/time and clinic info.
- **Profile:** view/update phone, addresses.

### 5.7 Owner Console (Super Admin Only, MVP)
- Manage **products**, **inventory**, **orders** (update fulfillment notes), **business hours** (read‑only in v1, but configurable at DB level), **content pages**.
- Basic KPIs: total revenue (orders + consultation fees), recent orders, next 7 days bookings.

---

## 6) Non‑Functional Requirements
- **Performance:** Lighthouse mobile ≥ 90; FCP < 1.8s, TTI < 3s.
- **Accessibility:** WCAG 2.1 AA; keyboard navigation, ARIA labels.
- **Security:** HTTPS everywhere; CSRF on mutations; rate‑limit auth/checkout; secure secrets; webhook HMAC verify.
- **Reliability:** 99.9% target; retries for webhook handling; idempotency on payment events.
- **Observability:** structured logs, error tracking (Sentry), simple ops dashboard.

---

## 7) Tech Stack & Architecture
- **Frontend:** Next.js (App Router), TypeScript, **shadcn/ui**, **lucide-react**, Tailwind, React Hook Form + Zod.
- **Backend:** Next.js Route Handlers (`/app/api/*`), **Prisma** ORM.
- **Database:** PostgreSQL (e.g., Neon/Aiven/Supabase).
- **Storage:** S3/Cloudinary for images.
- **Deploy:** Vercel; background tasks via Serverless functions/cron.
- **Payments:** **Paystack Standard** + Webhooks.
- **Auth:** Auth.js (Google, Apple).

**High‑level**: Client → Next.js (SSR/ISR) → API Routes → Prisma → Postgres.  
Payments: Client → Paystack Hosted → Webhook → API → DB update → Email.

---

## 8) Data Model (v1)

```mermaid
erDiagram
  User ||--o{ Order : places
  User ||--o{ Booking : has
  User ||--o{ Address : has
  Product ||--o{ OrderItem : part_of
  Order ||--o{ OrderItem : contains
  Category ||--o{ Product : groups

  User {
    uuid id PK
    string email unique
    string name
    string phone?
    datetime createdAt
    datetime updatedAt
  }
  Booking {
    uuid id PK
    uuid userId? FK
    string guestEmail?
    string guestName?
    datetime start
    datetime end
    int feeNGN  // 15000 base
    int taxNGN  // 7.5%
    int totalNGN
    string paymentRef
    string status  // 'confirmed' only
    datetime createdAt
  }
  Category {
    uuid id PK
    string name
    string slug unique
    text description?
    bool active
  }
  Product {
    uuid id PK
    uuid categoryId FK
    string name
    string slug unique
    text description
    int priceNGN       // pre-tax or tax-inclusive per config
    bool taxInclusive  // default false
    bool active
    json images
    int stock
  }
  Order {
    uuid id PK
    uuid userId FK
    int subtotalNGN
    int taxNGN
    int shippingNGN
    int totalNGN
    string paymentRef
    string status  // 'paid' | 'fulfilled' | 'delivered' | 'cancelled' | 'refunded'
    json shippingAddress
    text fulfillmentNote?
    datetime createdAt
  }
  OrderItem {
    uuid id PK
    uuid orderId FK
    uuid productId FK
    int qty
    int unitPriceNGN
    int lineTaxNGN
    int lineTotalNGN
  }
```

> **No pending booking records.** We only insert a Booking after verified payment. To preserve the user’s selected slot across the redirect, we pass it via Paystack metadata and re-validate availability upon webhook arrival.

---

## 9) API Design (Route Handlers)

**Auth**
- `POST /api/auth/[...nextauth]` – Google, Apple providers.

**Catalog & Shop**
- `GET /api/categories` – list categories.
- `GET /api/products` – list products (filters: category, q).
- `GET /api/products/:slug` – product details.
- `GET /api/cart` – current cart (authenticated) or local storage (guest).
- `POST /api/cart/items` – add; `PATCH /api/cart/items/:id` – update; `DELETE /api/cart/items/:id` – remove.
- `POST /api/checkout/order` – init Paystack tx with `{ orderId }`.

**Bookings**
- `GET /api/availability?date=YYYY-MM-DD` – returns 30‑min slots between 09:00–17:00 (Mon–Sat).
- `POST /api/checkout/booking` – create Paystack tx for consultation with metadata `{ date, start, end, guestEmail, guestName }` (or userId if logged in).

**Payments**
- `POST /api/paystack/webhook` – verify HMAC signature, then:
  - **Order:** mark paid, compute tax (7.5%), persist paymentRef, send receipt.
  - **Booking:** confirm slot availability; if free → create **Booking (confirmed)**; else → mark conflict and notify staff for manual follow‑up.

**User**
- `GET /api/me/orders` – list user orders.
- `GET /api/me/bookings` – list user bookings.

**Owner (Super Admin)**
- `POST/PATCH/DELETE /api/products/:id` – CRUD products.
- `PATCH /api/orders/:id` – update fulfillment note/status.
- (Optional) `POST /api/content/page` – manage static pages.

---

## 10) Booking & Payment Flows (Final v1)

### 10.1 Consultation Booking (Guest or Logged‑in)
1. User selects **date/time** (slot = 30 min) from available slots (09:00–17:00, Mon–Sat).
2. User enters basic details (name, email, phone).
3. App calls **`POST /api/checkout/booking`** → server calls **`POST /transaction/initialize`** to obtain **`authorization_url`** for **₦15,000 + 7.5% VAT** (with metadata `{start,end,email,name}`), then redirects the user.
4. User completes payment on **Paystack Standard Hosted Page**.
5. **Webhook** arrives → server verifies signature (+ optional REST verify):
   - If slot still available → **create Booking** with status **`confirmed`**, send email confirmation.
   - If slot conflict → do **not** create booking; store a “conflict” record and email user that the slot isn’t available with instructions to contact staff (manual refund if needed).
6. Success page shows **Confirmed** booking details (for logged‑in users, it also appears in **/dashboard/bookings**).

### 10.2 Shop Checkout
1. Authenticated user reviews cart.
2. `POST /api/checkout/order` creates Paystack transaction with line items and calculated **7.5% VAT**.
3. User pays on Paystack hosted page.
4. **Webhook** verifies → mark order **paid**, decrement stock, send receipt. Staff handles shipping manually.

---

## 11) Tax & Pricing
- **VAT 7.5%** applied to consultation and merchandise. Prices shown as tax‑exclusive with tax shown at checkout (or configurable to tax‑inclusive at product level). Invoices display subtotal, tax, shipping, total.
- Clinic is responsible for tax remittance and invoice compliance (TIN, address on invoice header).

---

## 12) Acceptance Criteria

**Booking**
- Selecting a valid slot and successfully paying creates a **Booking with status `confirmed`** only.
- If a paid transaction’s slot is no longer available, the system does not create a booking, logs a conflict, and emails the user to contact support.

**Shop**
- Anyone can view products; checkout requires Google/Apple sign‑in.
- Cart supports add/update/remove; totals reflect **7.5% VAT**.
- On webhook success, Orders are marked **paid**, inventory decremented, receipt emailed.

**Payments**
- Paystack **Standard Hosted Page** is used.
- Webhooks are verified (HMAC) and idempotent; duplicate events do not double‑charge or double‑create resources.

**Dashboards**
- Logged‑in users can view **booking** and **order** history.
- Owner can CRUD products and update order fulfillment notes.

---

## 13) Release Plan
- **MVP (this v1):** Marketing pages, availability calendar, consultation booking w/ Paystack hosted flow, shop + cart + checkout, dashboards, owner console (minimal), tax handling, webhook verification.
- **Phase 2:** Admin roles (reception/inventory), brand & content design system, blog/gallery, automated reschedule/cancel, shipping integrations, coupons/discounts.

---

## 14) Risks & Mitigations
- **Slot conflicts after payment:** Re‑validate slot on webhook; conflict flow + manual refund process.
- **Webhook delays/failures:** Retry with backoff; provide “processing” state on return URL with periodic status checks.
- **Bank transfer settlement latency:** Communicate that confirmation may take a moment; finalize only on verified event.
- **Manual shipping errors:** Staff checklist & audit notes in order admin.

---

## 15) Implementation Notes
- Use **shadcn/ui** components (Dialog, Sheet, Table, Form, Toast) and **lucide-react** icons.
- Validation via **Zod** (shared server/client).
- **Next/Image** for assets; ISR for marketing pages.
- **Prisma** schema reflects the ERD above; indices on `Booking.start` and `Order.createdAt`.
- **Idempotency keys** on webhook processing (Paystack reference).
- Emails via Postmark/Resend (transactional templates).

---

## 16) Open Confirmation (non‑blocking)
- Confirm if v1 appointment type is **Consultation only**, or if treatment bookings are also needed (still requiring the ₦15,000 consult payment first). If treatments are included, they will be scheduled manually post‑consult in v1.
