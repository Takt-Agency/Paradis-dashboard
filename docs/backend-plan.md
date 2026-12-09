# Paradis Direct — Backend plan

Status: **built** as a standalone repository `paradie/paradis-backend` (2026-12-08). See its `README.md` to run it.

The dashboard is a mock-up: its screens show **which services the platform needs**, not the final API. This plan designs the API from scratch around those needs, and lists what the dashboard must change to use it (§11).

**Product decisions taken**
- Real travellers (clients) and partners log in → public-facing platform: security, payments and data protection are first-class.
- Clients and partners **sign up themselves**. Partners stay `pending` until an admin validates them. **Staff (admin) accounts are created by admins.**
- **Every business rule is a setting** editable by admins (fees, deadlines, penalties, thresholds) — nothing hard-coded (§6).
- Still open, to be answered later: SMS provider, public website integration, hosting (§13).

---

## 1. Stack

| Topic | Choice |
|---|---|
| Runtime | Node.js 22 LTS, TypeScript |
| HTTP | Express 5 |
| Database | PostgreSQL 16 with **Prisma** (migrations, typed client) |
| Validation | zod, schemas shared with the dashboard |
| Sessions | httpOnly + Secure + SameSite=Lax cookie, sessions stored in Postgres |
| Passwords | argon2id |
| Jobs | **pg-boss** (queue stored in Postgres, no Redis), separate worker process or in the API in dev |
| Files | direct upload with signed URLs; dev driver = local disk, production = S3-compatible driver |
| Payments | FlexPay (Mobile Money + card) behind a provider interface; dev = simulated provider using the webhook code path |
| E-mail | transactional provider (Brevo / Mailjet / SES); templates stored in DB, editable in admin |
| SMS | provider to choose — behind an `SmsDriver` interface; **dev driver prints to the console** (and `sms_logs`) |
| Logs | pino, request id on every line |
| Tests | Vitest + Supertest against a real Postgres in Docker |

## 2. Repository layout (separate repositories)

The backend is its own repository, next to the dashboard:

```
paradie/
├─ Paradis-dashboard/        the Vite app (own repo)
└─ paradis-backend/          the API (own repo)
   ├─ src/
   │  ├─ app.ts · server.ts · worker.ts
   │  ├─ shared/             statuses, error codes, Amount + policy calculators, settings schema, permissions
   │  ├─ lib/                db, session, storage, mailer, sms, payment-provider, jobs, audit, settings…
   │  ├─ middlewares/        auth guards, origin check, rate limits, idempotency
   │  └─ modules/            one folder per domain, routers per audience
   ├─ prisma/                schema · migrations · seed/
   └─ test/
```

`src/shared` has no server code, so the dashboard can reuse the same statuses and calculators (copied, or published as a small package later).

## 3. API design

### 3.1 One prefix per audience
The audience is in the URL, so every router has a single guard and no query can leak across spaces. It also removes the ambiguity of an account that is both partner and client.

| Prefix | Who | Guard |
|---|---|---|
| `/api/v1/auth` | everyone | — (rate-limited) |
| `/api/v1/public` | public website, not logged in | — (read-only, cached) |
| `/api/v1/me` | any logged-in user acting as a **client** | session |
| `/api/v1/partner` | users with the partner role | session + partner role + activity + status |
| `/api/v1/admin` | staff | session + admin role + permission (§4) |
| `/api/v1/uploads` | logged-in users | session |
| `/api/v1/webhooks` | FlexPay | signature |

Inside each prefix, queries are always scoped: `/me/*` only returns the user's own rows, `/partner/*` only the partner's.

### 3.2 Conventions
- **Resources** are plural, kebab-case nouns. **State changes** are explicit actions: `POST /admin/establishments/:id/approve`. No generic `PATCH status`, because each action has its own rules, reason and audit entry.
- **Quotes have no side effect** → `GET` (`GET /me/bookings/:id/cancellation-quote`).
- **Lists** are paginated server-side, with the same parameters everywhere: `?page=1&pageSize=20&sort=-createdAt&q=…&status=…&<filters>` → `{ items, total, page, pageSize }`.
- **KPI cards** get a `summary` endpoint per list (`GET /admin/users/summary` → `{ total, byStatus, byRole… }`), computed with SQL `GROUP BY`. With server-side pagination, the browser no longer has every row to count. This is what the KPI rows added to the dashboard need.
- **Exports**: `GET …/export.csv` with the same filters as the list.
- **Responses** follow the shared types (with denormalised display fields such as `establishmentName`), built by each module's `dto`.
- **Errors**: `{ code, message?, fields? }` with stable codes from `src/shared/errors.ts` (`invalidCredentials`, `emailTaken`, `notFound`, `notAllowed`, `readOnly`, `cancelLocked`, `tooLate`, `alreadyPaid`, `notEnoughPhotos`, `claimClosed`, `inUse`…). HTTP: 401 not logged in · 403 not allowed / read-only · 404 · 409 state conflict · 422 validation · 429 rate limit.
- **Idempotency**: payments, refunds and booking creation accept an `Idempotency-Key` header, so a double click or retry never charges twice.
- **Money**: integer FCFA, never decimals. Rates stored as basis points (500 = 5 %). One rounding helper.
- **Dates**: `timestamptz` UTC. Booking deadlines are computed against check-in in the establishment's time zone (Benin: `Africa/Porto-Novo`).
- **IDs**: UUID keys + human references from DB sequences (`PD-24811`, `REC-1042`, `RMB-…`, `VRS-…`, lease numbers, ticket codes).
- **Language**: `Accept-Language: fr|en` selects localized content and e-mails; the user's saved language is used for anything sent later.
- **Audit**: every staff mutation writes an audit row (who, what, object, reason, before/after).

## 4. Accounts, sign-up and permissions

**Sign-up and login**
- Client: `POST /auth/register` → e-mail verification link → active.
- Partner: same sign-up with `asPartner` + company + activities (host / organizer / landlord) + payout method later. The account starts `pending`: the partner can prepare offers but nothing is published until an admin approves. An existing client can request partner access (`POST /me/partner-application`).
- Staff: created by an admin with the right permission (`POST /admin/staff`). They get an invitation e-mail with a link to set their password. Staff never self-register.
- `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/verify-email`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/change-password`.
- Security, because real users sign up:
  - rate limit on login, register and reset
  - lockout after repeated failures
  - password rules, plus a check against breached passwords
  - every session revoked on password change
  - CSRF protection (SameSite cookie + origin check)
  - optional 2FA for staff (TOTP), recommended for `superAdmin` and `finance`

**Roles**
- `client` (everyone), `partner`, `admin`; staff have one admin role: `superAdmin | admin | manager | support | realEstate | finance`.
- The permission matrix (15 modules × `view | manage | validate`, today in `src/auth/permissions.ts`) becomes a table, seeded with today's values and editable by `superAdmin`. Middleware: `requireAdmin('payments', 'validate')`.
- Sensitive money actions need two people: a payout above the threshold is approved by a different staff member than the one who created it.

**Partner gating**
- Each partner route checks the needed activity (hosting, events or rentals).
- Account status: `pending` → can prepare but not publish; `blocked` → read-only (`readOnly` error on every change).

## 5. Data model (PostgreSQL)

**Accounts**: `users` · `user_roles` · `partner_profiles` (company, activities, payout method encrypted) · `refund_methods` (encrypted) · `staff_invitations` · `sessions` · `email_verifications` · `password_resets` · `login_attempts`

**Settings and referential**: `settings` (key/value with types, §6) · `settings_history` · `role_permissions` · `categories` · `places` · `content_pages` · `email_templates` · `media_requirements`

**Catalogue**
- `establishments` (partner, name, category, place, description, address, status, review note)
- `room_types` (capacity, base price) · `availability` (one row per room type per day: units, price override, closed)
- `establishment_notes` (internal) · `favorites`
- `events` · `ticket_types` (price, capacity, sold) · `event_quotas` (rooms reserved for an event)
- `listings` (owner or agency mandate, rent, charges, deposit, status)
- `media` (owner type/id, storage key, dimensions, size, format, position, moderation status, reason)

**Bookings & tickets**
- `bookings` (reference, establishment, room type, client, check-in/out, guests, stay amount, service fee, total, status, payment status, `expires_at`, **`policy` jsonb snapshot**, §6)
- `booking_versions` (each change) · `booking_cancellations` (by, reason, refund, penalty, force majeure)
- `ticket_orders` (buyer, event, total, payment) → `tickets` (type, holder, unique QR token, status, used at)

**Rentals**: `rental_applications` · `application_documents` · `visits` · `leases` · `lease_signatures` (code hash, expiry, attempts, signed at, IP) · `rent_installments` · `deposits`

**Money** (append-only: amounts are never edited, corrections are new rows)
- `payments` — money in: kind, payer, object, amount, fee, method, status, FlexPay ref (unique), paid at
- `payment_events` — raw webhooks, for idempotency and audit
- `refunds` — money back to clients: payment, amount, reason, status, approved by, provider ref
- `payouts` — money out to partners: partner, period/object, gross, deductions, net, status, scheduled/executed, approval
- `penalties` — partner penalties: cancellation, amount, rule used, waived (by, reason), deducted in which payout

Splitting refunds (clients) from payouts (partners) keeps permissions, reports and reconciliation simple. The mock mixes them in one list.

**Support & platform**: `partner_cancellations` · `claims` · `claim_messages` · `attachments` (generic) · `conversations` / `conversation_messages` (client messages + AI hand-off) · `notifications` · `audit_logs` · `assistant_*` (settings, knowledge, unanswered questions, conversations)

Indexes on every foreign key, every status, `(partner_id, status)`, `(client_id, created_at)`, `bookings(check_in)`, `rent_installments(due_date, status)`, and unique on references, e-mail, FlexPay refs and QR tokens.

## 6. Business rules: all configurable

Admins edit every rule in **Paramètres**. Each change is validated, audited and stored in `settings_history`.

**Snapshot rule.** When a booking, ticket order or lease is created, the rules that apply to it are copied onto it (`policy` jsonb). Changing a setting affects **new** bookings only; nobody's existing booking changes under their feet. All calculations read the snapshot.

**Penalty and fee rules share one shape**, so any value is possible:

```ts
type Amount =
  | { type: 'percentOfStay';  rate: number }   // basis points
  | { type: 'percentOfTotal'; rate: number }
  | { type: 'fixed';          amount: number } // FCFA
  | { type: 'serviceFee' }                     // equal to the booking's service fee
  | { type: 'none' }
// optional on every rule: min, max (FCFA)
```

**Settings (defaults = today's demo values)**

| Group | Setting | Default |
|---|---|---|
| Service fees | stay / ticket / rent | 5 % / 10 % / 2 % of the amount (each an `Amount`) |
| Client changes | free change until | 72 h before check-in |
| Client cancellation | tiers, e.g. `[{ before: 72h, penalty: none }, { before: 48h, penalty: 50 % of stay }]`, locked below the last tier | as listed |
| Client cancellation | refund service fee? | no |
| Partner cancellation | allowed until | 48 h before check-in |
| Partner cancellation | penalty | `Amount`, default = service fee (today's code); the 5 % option is just another value |
| Partner cancellation | client refunded in full incl. fees | yes |
| Partner cancellation | tolerance / rolling window / action when exceeded | 3 / 12 months / block |
| Payments | unpaid booking expiry | 30 min |
| Payouts | delay after check-in / event end / rent paid | to define (e.g. 24 h) |
| Payouts | double-approval threshold | 5 000 000 FCFA |
| Claims | first-response deadline | 48 h |
| Rentals | signature code validity / attempts | 10 min / 5 |
| Rentals | rent reminder days before / after due date | e.g. 3 / 1, 7 |
| Media | photo/video types, max sizes, min resolution, min photos to submit | JPEG/PNG/WebP/HEIC ≤ 15 MB ≥ 1920×1080 · MP4/MOV ≤ 300 MB · 8 photos |

The calculators (`quoteChange`, `quoteCancellation`, `partnerPenalty`, `serviceFee`) live in the backend's `src/shared`. The dashboard uses them to show previews, and the API runs the same code as the authority.

**Lifecycle rules**
- **Bookings**
  - Creation: `pending` with availability held until `expires_at`. Paid → `confirmed`; not paid in time → `expired` and the hold is released.
  - Client changes add a version (status `modified`) and charge or refund the difference.
  - Client cancellation follows the tiers in the snapshot.
  - Partner cancellation: the client is refunded per the snapshot, a penalty is created and deducted from the partner's next payout, and the cancellation counter is checked. Above tolerance → the partner is blocked and their offers are hidden.
  - Admin actions: modify, cancel with a chosen refund, rehouse the client, mark force majeure (no penalty, not counted), waive a penalty.
  - Every status change goes through one state machine per entity, in one DB transaction together with its payment, refund, penalty and payout rows.
- **Tickets**
  - Buying locks the ticket type row, checks capacity and increments `sold` in the same transaction.
  - A QR code can be scanned only once.
  - Cancelling an event refunds every valid ticket (job).
- **Rentals**
  - Application: request visit → visit confirmed → file submitted → accepted / rejected / withdrawn.
  - Accepting creates a draft lease. The e-signature code is sent by SMS or e-mail and stored hashed.
  - Once fully signed: lease `active`, rent schedule generated, deposit held.
  - Installments go `upcoming → due → late`, with reminders.
  - At the end, the deposit is returned or retained.
- **Media**: the server re-checks type, size and dimensions; the browser's check is never trusted. Staff then moderate. Submitting an establishment requires the minimum number of approved photos.
- **Claims**
  - Statuses: `open → inProgress → waitingClient / forwarded (to the partner) → resolved / closed / rejected`.
  - The first-response deadline is tracked.
  - Support can create a refund from a claim. The client rates the claim after resolution.

## 7. Payments with FlexPay

1. `POST /me/payments` with `{ kind, objectId, method }` and an `Idempotency-Key` → creates a `pending` payment and calls FlexPay. The response says what to show next: Mobile Money "confirm on your phone", or a card redirect URL.
2. FlexPay calls `POST /webhooks/flexpay`. The API checks the signature, stores the raw event, and processes it once per FlexPay reference. Then:
   - the payment becomes `paid`, which confirms the booking, issues the tickets or marks the rent paid
   - notifications and e-mails go out
3. The client app polls `GET /me/payments/:id` until the payment is `paid`, `failed` or `expired`. A worker job also asks FlexPay about payments still pending, in case a webhook is lost.
4. Refunds and payouts are executed by jobs through FlexPay, with retries. Failures stay visible in admin with a retry action.
5. `POST /admin/payments/reconciliations` compares our records with FlexPay's report for a period.

## 8. Endpoints

`:id` = UUID. Every list has `/summary` and `/export.csv` variants where the screen needs KPIs or export.

### Auth — `/api/v1/auth`
`POST register` · `POST verify-email` · `POST login` · `POST logout` · `GET me` · `POST forgot-password` · `POST reset-password` · `POST change-password` · `POST accept-invitation` (staff)

### Public — `/api/v1/public` (website)
- `GET establishments` (search: place, dates, guests, category, price) · `GET establishments/:slug` · `GET establishments/:id/availability?from&to`
- `GET events` · `GET events/:slug` · `GET listings` · `GET listings/:slug`
- `GET categories` · `GET places` · `GET pages/:key` (CGU, policies…)

### Client — `/api/v1/me`
- **Profile**: `GET /` · `PATCH /` · `GET|PUT refund-method` · `POST partner-application`
- **Bookings**:
  - `POST bookings` (from the website) · `GET bookings` · `GET bookings/summary` · `GET bookings/:id`
  - `GET bookings/:id/change-quote?checkIn&checkOut&guests&roomTypeId` · `POST bookings/:id/change`
  - `GET bookings/:id/cancellation-quote` · `POST bookings/:id/cancel`
- **Tickets**: `POST ticket-orders` · `GET tickets` · `GET tickets/summary` · `GET tickets/:id` · `POST tickets/:id/cancel`
- **Favorites**: `GET favorites` · `PUT favorites/:establishmentId` · `DELETE favorites/:establishmentId`
- **Rentals**:
  - Applications: `POST applications` · `GET applications` · `POST applications/:id/withdraw`
  - Leases: `GET leases` · `GET leases/:id` · `POST leases/:id/signature-code` · `POST leases/:id/sign`
  - Rent: `GET rent-installments` · `GET receipts/:id/download`
- **Payments**: `POST payments` · `GET payments` · `GET payments/:id` · `GET refunds`
- **Claims**:
  - `POST claims` · `GET claims` · `GET claims/summary` · `GET claims/:id`
  - `POST claims/:id/messages` · `POST claims/:id/rating`
- **Messages**: `GET conversations` · `POST conversations/:id/messages` · `POST conversations/:id/request-agent`
- **Notifications**: `GET notifications` · `POST notifications/:id/read` · `POST notifications/read-all`

Notifications work the same way for partners and staff: everyone reads their own under `/me`.

### Partner — `/api/v1/partner`
- **Profile**: `GET profile` · `PATCH profile` · `PUT profile/payout-method`
- **Establishments**:
  - `GET establishments` · `GET establishments/summary` · `POST establishments` · `GET establishments/:id` · `PATCH establishments/:id` · `POST establishments/:id/submit`
  - Room types: `POST establishments/:id/room-types` · `PATCH room-types/:id` · `DELETE room-types/:id`
  - Availability: `GET establishments/:id/availability?from&to` · `PUT establishments/:id/availability` (bulk: dates, units, price, closed)
- **Media**: `POST media` (register an upload, §3) · `PATCH media/order` · `DELETE media/:id`
- **Bookings**: `GET bookings` · `GET bookings/summary` · `GET bookings/:id` · `POST bookings/:id/cancel` · `GET cancellations` (counter, tolerance, history)
- **Events**:
  - `GET events` · `GET events/summary` · `POST events` · `GET events/:id` · `PATCH events/:id`
  - Actions: `POST events/:id/submit` · `POST events/:id/cancel`
  - Tickets: `GET events/:id/tickets` · `POST tickets/scan` (QR check-in)
- **Rentals**:
  - Listings: `GET listings` · `GET listings/summary` · `POST listings` · `PATCH listings/:id` · `POST listings/:id/submit`
  - Applications: `GET applications` · `GET applications/summary` · `POST applications/:id/confirm-visit` · `POST applications/:id/accept` · `POST applications/:id/reject`
  - Leases: `GET leases` · `GET leases/summary` · `GET leases/:id` · `POST leases/:id/send-for-signature`
  - Rent: `POST rent-installments/:id/remind`
- **Money**: `GET payouts` · `GET payouts/summary` · `GET penalties`
- **Claims**: `GET claims` (forwarded to me) · `GET claims/summary` · `GET claims/:id` · `POST claims/:id/messages`
- **Stats**: `GET stats?period=`

### Admin — `/api/v1/admin` (each route also needs a permission, in brackets)
- **Staff and permissions**:
  - Staff [roles]: `GET staff` · `POST staff` (invite) · `PATCH staff/:id/role` · `POST staff/:id/deactivate`
  - Permissions [roles]: `GET permissions` · `PUT permissions`
  - Audit log [audit]: `GET audit-logs`
- **Users** [users]: `GET users` · `GET users/summary` · `GET users/:id` · `POST users/:id/disable` · `POST users/:id/enable` · `POST users/:id/send-password-reset`
- **Partners** [partners]:
  - `GET partners` · `GET partners/summary` · `GET partners/:id`
  - `POST partners/:id/approve` · `POST partners/:id/reject` · `POST partners/:id/block`
  - `POST partners/:id/unblock` [partnerUnblock]
- **Penalties** [penalties]: `GET partner-cancellations` · `GET partner-cancellations/summary` · `POST partner-cancellations/:id/force-majeure` · `POST penalties/:id/waive`
- **Catalogue** [catalog]:
  - Establishments: `GET establishments` · `GET establishments/summary` · `GET establishments/:id`
  - Establishment actions: `POST establishments/:id/approve` · `POST establishments/:id/request-changes` · `POST establishments/:id/suspend` · `POST establishments/:id/reactivate` · `POST establishments/:id/notes`
  - Events: `GET events` · `GET events/summary` · `POST events/:id/approve` · `POST events/:id/reject` · `POST events/:id/feature` · `DELETE events/:id/feature`
  - Event room quotas: `GET events/:id/quotas` · `PUT events/:id/quotas/:establishmentId`
  - Media: `GET media` · `GET media/summary` · `POST media/:id/approve` · `POST media/:id/reject`
- **Bookings** [bookings]:
  - `GET bookings` · `GET bookings/summary` · `GET bookings/:id`
  - `POST bookings/:id/modify` · `POST bookings/:id/cancel`
  - Rehousing: `GET bookings/:id/rehousing-options` · `POST bookings/:id/rehouse`
- **Rentals** [rentals]:
  - Listings: `GET listings` · `POST listings/:id/approve` · `POST listings/:id/reject`
  - `GET applications` · `GET leases` · `GET rent-installments` · `GET deposits` · `GET rentals/summary`
- **Money** [payments]:
  - Payments: `GET payments` · `GET payments/summary`
  - Refunds: `GET refunds` · `POST refunds` (manual, from a payment or a claim)
  - Payouts: `GET payouts` · `GET payouts/summary`
  - `POST payouts/:id/approve` [validate] · `POST payouts/:id/retry`
  - `POST payments/reconciliations`
- **Claims** [claims]:
  - `GET claims` · `GET claims/summary` · `GET claims/:id` · `GET agents`
  - `POST claims/:id/messages` · `POST claims/:id/request-info` · `POST claims/:id/assign` · `POST claims/:id/forward`
  - `POST claims/:id/resolve` · `POST claims/:id/close` · `POST claims/:id/reject`
- **Referential and content** [referential]:
  - Categories: `GET categories` · `POST categories` · `PATCH categories/:id` · `DELETE categories/:id`
  - Places: `GET places` · `POST places` · `PATCH places/:id` · `DELETE places/:id`
  - Pages: `GET pages` · `PUT pages/:key`
- **Notifications and e-mails** [notifications]: `GET email-templates` · `PUT email-templates/:key`
- **Settings** [referential, superAdmin only for money rules]: `GET settings` · `PUT settings` · `GET settings/history` · `GET|PUT media-requirements`
- **AI assistant** [assistant]:
  - Conversations: `GET assistant/conversations` · `POST assistant/conversations/:id/take-over` · `POST assistant/conversations/:id/messages` · `POST assistant/conversations/:id/close`
  - Knowledge: `GET assistant/unanswered` · `GET assistant/knowledge` · `POST assistant/knowledge` · `PATCH assistant/knowledge/:id` · `DELETE assistant/knowledge/:id`
  - `GET|PUT assistant/settings` · `GET assistant/insights`
- **Stats** [dashboard]: `GET stats?period=`

### Uploads and webhooks
- `POST /api/v1/uploads` `{ purpose, fileName, contentType, size }` → checks the rules for that purpose and returns a presigned URL plus an `uploadId`.
  - The browser uploads straight to storage.
  - The `uploadId` is then attached to a media item, claim message, application or lease document.
  - A job checks the file (real type, dimensions, video length) before it becomes visible.
- `POST /api/v1/webhooks/flexpay`

## 9. Background jobs (BullMQ worker)

| Job | When |
|---|---|
| Expire unpaid bookings / ticket orders, release holds | every minute |
| Poll FlexPay for pending payments | every 2 min |
| Mark stays `completed`, schedule partner payouts per settings | hourly |
| Execute scheduled payouts and refunds (skip those awaiting approval) | every 15 min |
| Rent installments `upcoming → due → late` + reminders | daily 08:00 |
| Claims first-response deadline → overdue + alert support lead | every 15 min |
| Partner cancellation window recount (unblock eligibility) | daily |
| Lease ending soon, signature code expiry | daily |
| Refund all tickets of a cancelled event | on event cancel |
| E-mails / SMS / in-app notifications | queue |
| Uploaded file checks, thumbnails, video probe | on upload |
| Reconciliation report, DB backup check | nightly |

## 10. Build order

Each step ends with the matching dashboard screens working with `VITE_USE_MOCKS=false` (the dashboard is switched module by module, §11).

1. **Foundations**:
   - backend repository, `src/shared`, Postgres, dev drivers (console mail/SMS, simulated payments, local files)
   - Express skeleton, error format, logging, Prisma
   - a dev seed with the demo accounts
2. **Accounts**: sign-up, e-mail verification, login, password reset, sessions; staff invitations, permission matrix, audit log; profiles.
3. **Settings and referential**: settings with history and snapshot helpers, categories, places, pages, e-mail templates, notifications.
4. **Partners and catalogue**:
   - partner approval and blocking
   - establishments, room types, availability
   - events, listings
   - uploads, media moderation
5. **Bookings**: public search and availability; booking creation with hold; change, cancel and quote rules; admin actions; partner cancellation, penalties and blocking.
6. **Payments**: FlexPay, webhooks, polling, refunds, payouts, double approval, reconciliation.
7. **Tickets**: orders, QR codes, scanner, event cancellation.
8. **Rentals**: applications, leases, e-signature, rent schedule, reminders, deposits.
9. **Claims and messaging**: claims, attachments, deadlines, forwarding to partners, ratings, client conversations.
10. **Summaries and stats**: the KPI `summary` endpoints, admin and partner dashboards.
11. **AI assistant**: knowledge base, conversations, hand-off to agents (needs an LLM provider choice).
12. **Hardening**:
    - security headers, CORS limited to the dashboard and site, staff 2FA
    - backups and restore test, monitoring and alerts
    - load test on search, booking and payment
    - personal-data export and deletion (users' rights)

## 11. Dashboard changes needed

1. `src/lib/api.ts`: base URL `/api/v1`, plus a handler that sends the user to login on 401.
2. **Services**: switch each `services/` file to the new paths when its backend module is ready. The screens don't change; only the calls inside services do.
3. **Lists**: server-side pagination, filters and sort (the `DataTable` already supports paging, so it needs a "server" mode), and the KPI rows read the `summary` endpoints instead of counting rows in the browser.
4. **Auth pages**: sign-up (client / partner), e-mail verification, forgot and reset password, accept staff invitation.
5. **Payments**: the payment modal gets a waiting state ("confirm on your phone") and polls the payment status.
6. **Uploads**: media, claim attachments and application documents go through `/uploads`.
7. **Settings page**: rebuilt around the configurable rules of §6 (penalty type + value, cancellation tiers, fees, thresholds).
8. **Staff**: an "invite staff member" screen in Rôles et permissions.
9. **Partner sign-up flow**: the `pending` banner already exists. It needs a "complete your profile / payout method" checklist.
10. **Shared code**: `src/domain/*` reuses `paradis-backend/src/shared` (copy or small package) so both sides use the same statuses and calculators.

## 12. Security and compliance checklist (public-facing)

- **Encryption**: HTTPS only, HSTS. Payout and refund details encrypted at rest. Card data is never handled by us; it stays with FlexPay.
- **Abuse protection**: rate limits on auth, search and payments. CAPTCHA on sign-up and reset if abused.
- **Validation and access**: every input validated by zod. Every object access checked against ownership or permission. File uploads type-checked and size-limited, served from a separate domain.
- **Auditing and backups**: audit log on all staff actions. Daily backups, with a restore test.
- **Personal data** (Benin's Code du numérique, GDPR for EU travellers):
  - privacy policy and consent
  - account deletion and data export
  - retention periods for documents (ID papers in rental applications)

## 13. Open questions (to answer later)

1. SMS provider for signature codes and reminders (e-mail fallback until then).
2. Public website: does it use `/public` + `/me` from this API? It now has to, since booking creation lives here.
3. Hosting: API, worker, Postgres, Redis, storage.
4. LLM provider for the AI assistant.
5. Payout timing defaults (how long after check-in / event / rent payment).
