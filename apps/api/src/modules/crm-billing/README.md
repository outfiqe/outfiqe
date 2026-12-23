# CRM Billing

## Purpose

Per-seat subscription billing for a CRM tenant organization: a 60-day (two-month) no-card trial, paid plans
that unlock the advanced CRM features (pipeline, deals, tickets, reporting), and monthly renewal —
all on Outfiqe's existing eSewa/Khalti payment gateways, not Stripe. Nothing about _access_ to the
CRM is gated here; only the advanced feature set is.

## Structure

- `crm-billing.errors.ts` — `crmBillingErrors`, the errors this module raises from more than one place.
- `crm-billing.constants.ts` — `CRM_PLAN_CATALOG` (enum-keyed plan definitions: per-seat price,
  seat bounds), trial/period/renewal windows, reconciliation timings, checkout rate-limit config.
- `crm-billing.types.ts` — `Subscription`/`SubscriptionInvoice` record shapes, the checkout-redirect
  union, `BillingOverview`, and the `AdvancedFeatureGateInput` the gate rule takes.
- `crm-billing.utils.ts` — pure functions: `isAdvancedCrmEnabled` (the feature-gate rule),
  `getPlanDefinition`, `clampSeatsToPlan`, `calculateInvoiceAmount`, `toSubscriptionInvoiceRecord`.
- `crm-billing.repository.ts` — every Prisma query, scoped to a tenant via
  `subscription: { organizationId }` on invoice reads. `settleInvoiceAsPaid` claims the invoice
  with a status-guarded `updateMany` before advancing the subscription, inside one transaction.
  `findOpenInvoiceForSubscription` / `refreshOpenInvoice` back the one-open-invoice-per-subscription
  rule (see Non-obvious rationale).
- `crm-billing.service.ts` — checkout / pay-outstanding-invoice / verify / cancel business rules,
  the `CrmBillingProvider → PaymentProvider` registry, and `resolveAdvancedFeaturesForOrganization`
  (called by `crm-access`'s `GET /crm/organization` so the admin UI can gate without guessing).
- `crm-billing.controller.ts` / `crm-billing.routes.ts` — routes mounted at `/api/crm/billing` in
  `app.ts`, ahead of `/api/crm`; every route runs `resolveTenant` + `requireAuth` +
  `requirePermission("billing:read" | "billing:manage")` from `crm-access`.
- `crm-billing.schemas.ts` — Zod request validation.
- `crm-billing.jobs.ts` — `runCrmSubscriptionRenewalSweep` and `runCrmBillingReconciliationSweep`;
  their `{ name, run, intervalMs }` entries are composed into `src/jobs/scheduled-jobs.ts`. The
  renewal sweep publishes `CRM_INVOICE_OPENED` for each renewal invoice and
  `CRM_SUBSCRIPTION_LAPSED` when a subscription goes past due or is canceled, so billing
  managers also get a bell notification.
- `crm-billing.middleware.ts` — `requireAdvancedCrmFeatures`, a `402 ADVANCED_FEATURES_LOCKED`
  gate the advanced CRM modules (`crm-relationships`, `crm-pipeline`, `crm-activities`,
  `crm-tickets`, `crm-reporting`) stack after `resolveTenant` to block advanced features on a
  lapsed trial with no active subscription.
- `*.integration.test.ts` — end-to-end through `testApp` with the providers mocked;
  `crm-billing.utils.test.ts` — the pure gate/pricing rules.

## Funnel

**User-facing:** a member with `billing:manage` opens `/crm/billing`, picks a plan + seat count +
gateway, and is redirected to eSewa/Khalti. On return, the page verifies the charge server-side and
the subscription flips to `ACTIVE`. Each month the renewal job opens the next invoice and emails
the billing contacts a pay link; an unpaid renewal shows as an outstanding invoice on the billing
page with a "Pay now" action. Letting a renewal lapse moves the subscription to `PAST_DUE` and,
after a grace window, `CANCELED` — at which point advanced CRM features are gated behind
`PlanGateBanner`.

**Technical:** `crm-billing.routes.ts` → `resolveTenant` → `requireAuth` → `requirePermission` →
`crm-billing.controller.ts` → `crm-billing.service.ts` → `PaymentProvider.initiate` /
`.verify` (the eSewa/Khalti singletons from `#modules/payments/providers`) → `crm-billing.repository.ts`
→ Postgres. The renewal and reconciliation sweeps run the same repository/service paths on a timer.

## Non-obvious rationale

- **The renewal email and the bell reach the same people.** Both use
  `crmAccessRepository.findActiveMemberUserIdsHoldingAnyPermission` with
  `billing:manage`, which always includes the owner. Before, the email had its own copy of that
  rule.
- **In-house subscription state, because neither gateway has a recurring-billing object.** eSewa
  and Khalti are one-time-payment gateways — there's no provider-side subscription to mirror. The
  `Subscription` row (`status`, `currentPeriodEnd`, `cancelAtPeriodEnd`) is the source of truth;
  renewal is a scheduled job that opens the next `SubscriptionInvoice` and drives a fresh
  `provider.initiate`, exactly as the order-payments module already does for checkout.
- **`SubscriptionInvoice` carries its own charge state instead of reusing `PaymentTransaction`.**
  `PaymentTransaction.orderId` is a non-null FK to `Order`; making it nullable + adding a
  subscription link would be an invasive change to the live checkout path. A subscription invoice
  is a distinct domain object, so its `provider` / `providerRef` / `rawResponse` / `paidAt` live on
  the invoice row — the _reused_ part is the `PaymentProvider` interface, not a second generic
  ledger.
- **The redirect back from the gateway is never trusted.** `POST /billing/invoices/:id/verify`
  makes a server-to-server `provider.verify` call and only then marks the invoice `PAID` and
  advances the subscription — the same rule `orders`/`payments` already follow. The reconciliation
  sweep re-runs that verify for invoices stuck `OPEN`, and voids them after the 60-minute expiry
  window (mirrors `payment.reconciliation.ts`).
- **Only a confirmed payment changes what a tenant can use.** `isWithinPaidPeriod` (status `ACTIVE`
  and `currentPeriodEnd` in the future) is the one rule for paid access, shared by the feature gate
  and by `resolveSeatLimit` in `crm-access`. It reads the date, so access ends on time even when the
  renewal sweep is late. `isAdvancedCrmEnabled` adds a running organization trial and the platform
  organization to it.
- **A `TRIALING` subscription means checkout was started and nothing has been paid.** An invoice
  needs a `Subscription` row, so `findOrCreateUnpaidSubscription` creates one at checkout; it grants
  no features and no seats. For an existing subscription, checkout changes only the invoice: the new
  plan and seats apply when `settleInvoiceAsPaid` runs.
- **A payment link is stored only if its invoice is unchanged.** `markInvoiceInitiatedIfUnchanged`
  matches the plan, seats and amount the link was created for, so a link can't be attached to an
  invoice that another tab has since changed; that request gets `409 CHECKOUT_CHANGED`.
- **Every subscription leaves `ACTIVE` when its period ends.** The renewal sweep marks it `PAST_DUE`
  whether or not its renewal invoice is already open (renewals open 3 days early), or `CANCELED` when
  the owner chose not to renew. Cancelling also voids a renewal invoice nobody started paying, so a
  returning customer goes through checkout and gets a full new period.
- **`settleInvoiceAsPaid` is claim-first.** It flips the invoice `OPEN → PAID` with a
  status-guarded `updateMany` and bails if that claimed zero rows, so a double verify (user + the
  reconciliation sweep racing) advances the subscription exactly once.
- **Checkout can never sell fewer seats than the org has active members** (`Math.max(clampSeatsToPlan(...), activeSeatCount)`),
  and the renewal invoice is priced off the subscription's current seat count — so seat changes in
  `crm-access` flow into billing without a separate sync.
- **The advanced-feature gate lives here but is surfaced through `crm-access`.**
  `isAdvancedCrmEnabled` only needs the organization's `isPlatformOrg`/`trialEndsAt` and the
  `Subscription` row, so `crm-access`'s org-context response calls
  `crmBillingService.resolveAdvancedFeaturesForOrganization`. The dependency is one-directional:
  `crm-billing` imports `crm-access`'s middleware/utils; `crm-access`'s controller imports
  `crm-billing`'s service; no file sits on both sides, so there's no import cycle.
- **The renewal invoice is opened without a provider attached.** A renewal doesn't know which
  gateway the org will use this cycle, so the job creates an `OPEN`, provider-less
  `SubscriptionInvoice` and emails a pay link; `POST /billing/invoices/:id/pay` attaches the chosen
  provider and initiates payment against that existing invoice.

- **The return URL carries the invoice id in the path, not a query param.**
  `buildReturnUrl` → `/crm/billing/return/:invoiceId`, matching the storefront's
  `/payments/:provider/callback/:orderId`. eSewa v2 appends `?data=<base64>` to `success_url`
  verbatim; a query param (`?invoiceId=X`) would come back as `?invoiceId=X?data=…` and parse with
  the blob attached, so the follow-up `POST /crm/billing/invoices/:id/verify` would 404. The admin
  route is `_authenticated.crm.billing.return.$invoiceId.tsx` and `BillingReturnPage` reads the
  param, never a search param. `successUrl` and `failureUrl` are the same URL here (no
  failed-redirect UX like the storefront's `/failed`).
- **`GET /billing/invoices` leaves voided invoices out unless `includeVoided=true`.** A checkout whose provider call fails ends up `VOID` (the gateway was unreachable, the charge failed, or the 60-minute expiry passed). Those rows are an audit trail, not something a customer needs in their history, so the default list shows only open and paid invoices. The admin billing page has a "Show voided invoices" checkbox that sends the flag. The unpaid-invoice banner only looks at open invoices, so it is unaffected.
- **A brand workspace starts with no trial and one free staff seat.** `POST /brands/me/workspace`
  creates it with `trialEndsAt` null, so the advanced features stay locked until the owner picks a
  plan here. Outside a paid period, `crm-access` limits the workspace to the owner plus
  `BRAND_WORKSPACE_FREE_STAFF_SEATS` (1) staff seat; within one, `subscription.seats` applies. Checkout still never sells fewer seats than the active members.
- **An admin can give a brand workspace a free trial of the premium features.** There is no
  brand-facing way to start one; `crm-access` owns the grant, the early end, the seat rule and the
  expiry sweep (see its README). This module's gate is unchanged: `isAdvancedCrmEnabled` reads
  `trialEndsAt`, so a granted trial unlocks the advanced features until that date, and ending it
  early (which sets `trialEndsAt` to now) locks them again straight away.
- **A subscription can only ever have one `OPEN` invoice at a time**, enforced by a partial unique
  index (`subscription_invoices_one_open_per_subscription_key` on `subscription_id WHERE status =
'OPEN'`, hand-written into its migration since Prisma's schema DSL can't express a partial
  unique — same pattern as `withdraw_policies`/`gateway_fee_rates`/`coupon_redemptions`).
  `checkout()` checks for an existing open invoice first and reuses it (`refreshOpenInvoice`,
  updating its plan/seats/amount to the new request and clearing the stale `provider`/`providerRef`
  so a fresh payment attempt starts clean) instead of creating a second one; the `createInvoice`
  call is still wrapped in a catch for the constraint itself, so two truly concurrent checkout
  requests can't both slip past the initial check and create duplicates either. Before this, a
  double-click, a stale second tab, or a retried request each created their own `OPEN` invoice,
  and nothing ever voided the sibling once one of them got paid — the tenant would see a paid
  invoice and a stray still-open one side by side.
