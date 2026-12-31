# logistics

## Purpose

The admin screens for Outfiqe-run delivery. Hub staff set up the hubs, and later run riders,
pickups, parcels and delivery partners. The behaviour is described in
`docs/PRD-ORDER-LOGISTICS.md`. The API lives in `apps/api/src/modules/logistics`.

## Structure

The feature is built in steps. Each topic folder has its own layer folders, following the admin
feature layout.

The lists here are drawn with the shared record list (`@outfiqe/components`, `record-list/`), so
loading, error with "Try again", empty, count and "Load more" behave the same on every page.
Status wording and colours are `StatusDescription` maps in each topic's `constants/`.

- `hubs/` — the Hubs page (`/logistics/hubs`).
  - `api/hubsApi.ts` — list, create, update and set pickup coverage (`PUT .../pickup-coverage`), against
    `/api/logistics/admin/hubs`. `api/hubsSchemas.ts` holds the matching Zod schemas.
  - `components/`:
    - `HubsPage.tsx` — the heading, "Add hub", the list (with a search box from 6 hubs up), loading, empty and error states.
    - `HubCard.tsx` — one hub's schedule and pickup places (a place the hub does not cover reads "Not X").
    - `HubFormModal.tsx` — add or edit a hub, including how many numbered shelf spots it has.
    - `HubPickupCoverageModal.tsx` — choose the places the hub's riders collect from with the shared
      `CoverageRulesEditor`, each with an Include/Exclude switch.
  - `schemas/hubForm.schema.ts` — form validation: times as HH:mm, closing after opening, at
    least one working day, round times as a comma-separated list.
  - `utils/hubForm.utils.ts` — form ↔ request conversion, round-time parsing and the
    working-day label.
  - `constants/` — the query key and the weekday list with Nepal's defaults (Sunday–Friday,
    `Asia/Kathmandu`).
  - `hooks/useHubs.ts` — the hubs query.
- `delivery-coverage/` — location-based coverage, shared by Hubs and Delivery partners, and the Coverage
  gaps page (`/delivery-zones/coverage-gaps`, a sub-page of Delivery zones next to Locations). It is
  not named `coverage/` because that folder name is git-ignored.
  - `api/coverageSchemas.ts` — rule views, the four gap kinds and gap rows; `api/coverageGapsApi.ts`
    reads `GET /api/logistics/admin/coverage-gaps`.
  - `components/CoverageRulesEditor.tsx` — `LocationTreePicker` plus, inside each chip, an
    Include/Exclude switch (and a priority field for couriers). `CoverageGapList.tsx` lists gaps;
    `CoverageGapsPage.tsx` groups them by kind with an explanation and fix links, an empty state
    ("No coverage gaps"), loading skeletons and an error with retry.
  - `utils/coverageRules.utils.ts` — draft rules from the API views, picker selection merging and
    request bodies; `utils/coverageGroups.utils.ts` — gaps grouped in a stable kind order.
- Feature root, shared by the pages below:
  - `hooks/useSelectedHub.ts` — the open hubs and the one being looked at (the first open hub
    until staff pick another).
  - `components/HubPicker.tsx` — the hub dropdown; `components/NoOpenHubsNotice.tsx` — the empty
    state linking to Hubs when no hub is open.
  - `testing/logisticsFixtures.ts` — hub and rider fixtures and MSW helpers for the page tests.
- `riders/` — the Riders page (`/logistics/riders`).
  - `api/ridersApi.ts` — list by hub (cursor-paged), active riders for a hub, invites, invite, ID
    check, status change, against `/api/logistics/admin/riders`.
  - `components/`: `RidersPage` (hub picker, search by name, phone or vehicle number, invites waiting, rider list, "Invite rider"),
    `RiderCard` (status, employment type, ID check and the allowed actions), `InviteRiderModal`,
    `IdentityCheckModal`, `PendingRiderInvites`.
  - `utils/riderActions.utils.ts` — which actions a rider's status allows, and whether a contractor
    still needs an ID check.
  - `schemas/riderForms.schema.ts`, `constants/` (labels, badge tones, query keys), `hooks/`.
- `pickup-board/` — the Pickup board page (`/logistics/pickup-board`).
  - `api/pickupBoardApi.ts` — waiting bags by location, rider visits, assign, cancel, against
    `/api/logistics/admin/pickup-board` and `/api/logistics/admin/rider-tasks`.
  - `components/`: `PickupBoardPage`, `PickupLocationCard` (one location's waiting bags to
    collect and returns to take back, all ticked by default; a visit can be returns only),
    `AssignRiderModal` (rider, round start with one-tap buttons for today's round times),
    `RiderTasksSection` and `RiderTaskRow` (visits with progress; "Cancel visit" before anything
    is collected, which puts its returns back at the hub).
  - `utils/roundTime.utils.ts` — round time ↔ `datetime-local` value.
- `bag-tags/` — the Bag stickers pages.
  - `/logistics/bag-tags` — `BagTagsPage` with `CreateBagTagBatchForm` (1–500 stickers) and the
    batch list.
  - `/logistics/bag-tags/$batchId` — `BagTagSheetPage`, a printable grid of the batch's unused
    stickers (QR via the shared `QrCode` + the code underneath). It prints through the
    `[data-print-sheet]` rule in `src/index.css`, which hides the rest of the admin shell.
- `hub-operations/` — the hub floor, against `/api/logistics/hub`.
  - `CheckInPage` (`/logistics/check-in`) — staff type the units in a bag, scan or type its pickup
    code, then stick a new sticker on it and scan that (`QrScanner` from `@outfiqe/components`; a
    USB scanner types into its code box). A bag that already has a sticker checks in from that one
    scan. `hooks/useBagCheckIn.ts` holds the steps: the count is locked while a bag is in progress,
    **Start this bag again** drops it, a refused sticker (unknown, used or another hub's) keeps the
    count and pickup code so staff scan another, and any other refusal goes back to the pickup
    scan. Each attempt gets its own `Idempotency-Key`. `ScanLog` lists this session's results,
    with short counts and refusals called out. At a hub with shelf spots, `ShelfNotice` shows the
    shelf number large above the scanner, with how many of the order's bags are here; it is a
    live region and clears on the next scan, so it never refers to a bag staff have moved on
    from. The wording is in `utils/shelfInstruction.utils.ts`. The camera is off when the page opens
    (`cameraStartMode` `ON_REQUEST`), because hub laptops mostly use a USB scanner. **Scan with
    camera** turns it on and **Turn off camera** stops it. Once on, it stays on between bags and
    only pauses until the next count is typed, so it doesn't restart for every bag. The hand-over
    page works the same way.
  - Every hub page (check-in, packing, hand-over, parcels, pickup board, riders, bag stickers)
    shows "couldn't load the hubs" with **Try again** when the hubs request fails, instead of
    "No open hubs".
  - `PackingPage` (`/logistics/packing`) — orders with bags at the hub. `OrderToPackCard` shows
    each bag with its sticker code, the order's shelf spot and an "All bags here" badge when no
    more are coming to this hub; `InspectionModal` records failed units (refunded by the API);
    `PackParcelModal` asks for weight and pieces, and for "pack only what's here" when bags are
    still coming. "Pack
    parcel" waits until every bag here is inspected.
    `BagScanner` takes a sticker or pickup code (`GET /hub/bags/lookup`, read permission is
    enough). `ScannedBagResult` moves a waiting order to the top with that bag marked "Scanned
    bag", and otherwise shows `BagDetailsPanel`: what is in the bag, its stage, and the parcel code
    and delivery date. The lookup's query key sits under the orders-to-pack key, so inspecting or
    packing refreshes it.
  - `HandoverPage` (`/logistics/handover`) — scan each parcel label as the partner collects it.
  - `api/`, `hooks/` (one per call), `constants/` (pickup status labels, parcel defaults, query
    keys).
- `shipments/` — parcels, against `/api/logistics/hub/shipments`.
  - `ParcelsPage` (`/logistics/parcels`, `?queue=`) — To book / Ready to hand over / With the
    partner / Finished, each with a count (`useParcelCounts`), and a search box for the parcel
    code or number, order number or recipient. `ParcelCard` shows the code large with a copy button, the cash to
    collect, a "Label needs printing" badge, `ManualBookingForm` (the partner's parcel number)
    and "Change partner" (`RebookParcelModal`). `ParcelBookingActions` decides what booking help
    to show: "Booking with …" while a connected partner is booking it, the partner's reason and
    **Try again** (`useRetryParcelBooking`) when that booking failed, and `ManualBookingForm` for
    a manual partner or a failed booking.
  - `ParcelNextStep` — a "Next:" line on the card and the detail page, from
    `utils/parcelNextStep.utils.ts`: choose a partner → book it in their portal and type their
    number → print the label → hand it over → upload the partner's status sheet (manual partners
    only). Staff see what comes next before the server has to refuse a step done too early.
  - `ParcelDetailPage` (`/logistics/parcels/$shipmentId`) — the next step and, while the parcel
    waits for its booking, the same `ParcelBookingActions` as the card, so the partner's number
    can be typed here too. Contents, partner and the full event timeline
    (`utils/parcelEvent.utils.ts` turns event codes into words), plus
    `RecordParcelUpdateModal` for a status the partner gave by phone (or a logged correction).
    For a parcel that went out with a partner, **Check in return** opens `ReturnCheckInModal`:
    why it came back (refused or unreachable, wrong or damaged item, damaged by the partner, with
    what each one means for the refund in `RETURN_OUTCOME_HINTS`) and, per item, how many units
    are fine and how many are damaged (`POST /api/logistics/hub/shipments/:id/return-check-in`).
    Once checked in, the page says what was decided and any claim against the partner.
  - `ParcelLabelPrintPage` (`/logistics/parcels/$shipmentId/label`) — the 100 × 150 mm label: our
    code as text and QR, the recipient, the cash to collect and the partner. Printing marks the
    label printed, which is what the handover scan checks. The `[data-parcel-label]` rule and
    `@page parcel-label` in `src/index.css` set the page size.
- `partners/` — delivery partners, against `/api/logistics/admin/partners`.
  - `PartnersPage` (`/logistics/partners`) and `PartnerFormModal` (name, code, connection,
    parcel-number pattern, cash days, tracking link, usual fee per parcel, collects cash, active).
    The usual fee is optional and feeds the courier cost in the margin report. A pattern with no part
    that changes (`SANSAR-`) would refuse every real number, so the form says so under the field,
    suggests `SANSAR-\d+` and keeps Save off until it's fixed. The API refuses it too, but its
    validation errors only reach this screen as "Invalid request", so the form has to explain it.
  - `PartnerDetailPage` (`/logistics/partners/$partnerId`) — `PartnerAccountsSection` (our merchant
    account per hub in the partner's country), `PartnerCoverageSection` (places the courier delivers to
    per hub, with include/exclude and a priority; "Edit coverage" opens `PartnerCoverageModal`, which
    asks the API for the gaps a save would leave using `?dryRun=true` and warns before "Save anyway"), `PartnerStatusNamesSection` (their status words → ours) and
    `PartnerStatusImportSection` (upload a CSV; a row-by-row report comes back).
    `utils/readTextFile.ts` reads the file with `FileReader`.
  - Picking a connected option shows `CONNECTED_PARTNER_HINTS` under it:
    - only use it once a developer has built that partner's connection;
    - their API address and keys go in server settings, linked by the hub account's secret name;
    - our update address appears on the partner's page after saving.

    The reference `HTTP_JSON` option is labelled "for testing", because real couriers each need
    their own connection file.

  - For a connected partner (any connection but manual) the form also asks how they send parcel
    updates, and the detail page adds `PartnerConnectionSection` (the webhook address with a copy
    button, and per hub account which secrets are set — never the secrets) and
    `PartnerWebhookReceiptsSection` (every update received, cursor-paged, with **Send missed
    updates again** for the last day, 7 or 30 days).
- `refusals/` — `DeliveryRefusalsCard`, on the admin order page: whether cash on delivery is on for
  that order's customer, how many deliveries they refused in the last year (by account or phone),
  and **Clear refusals** with a required reason (`TextPromptModal`), which the API writes to the
  audit log. The card hides itself for staff without logistics access (the request answers
  `403`).
- `alerts/` — `LogisticsAlertsPage` (`/logistics/alerts`, "Delivery alerts"), first in the
  Logistics group:
  - open or resolved alerts, filtered by type with each type's open count;
  - each `LogisticsAlertRow` links to its parcel or order, and says how a resolved alert was
    cleared (on its own, or by whom and why);
  - **Resolve** asks for a note (`TextPromptModal`), for staff with manage access;
  - names come from `LOGISTICS_ALERT_LABELS` in `@outfiqe/utils`, the same text the staff
    notification and push use.
- `rider-pay/` — `RiderPayPage` (`/logistics/rider-pay`, "Rider pay"):
  - `RiderPayRateSection` — the contractor pay in effect, flagged when it's still the launch
    default, and every rate set with **Switch off** for active ones. **Change pay** opens
    `RiderPayRateModal`: per visit, per extra bag, wasted visit and an optional start time.
  - `RiderEarningsSection` — every rider's earnings, filtered by status, with **Void** and a
    required reason (`TextPromptModal`) for on-hold or ready ones.
- `cod/` — `CodPage` (`/logistics/cod`, "Partner cash"):
  - `CodPartnerSummaryList` — one card per partner holding cash: how much, how many parcels, the
    oldest delivery and how much is past the partner's limit.
  - `UnremittedParcelsSection` + `UnremittedParcelsTable` — that partner's delivered cash parcels
    not paid in yet, with an "only overdue" filter. Staff with manage access tick parcels and
    adjust each partner fee, which starts at the partner's quoted fee.
  - `RecordRemittanceModal` — reference, arrival date and the amount the bank shows. It warns
    when that amount isn't the ticked cash minus fees; the API refuses it either way.
  - `CodRemittancesSection` + `CodRemittanceDetailModal` — payments already recorded, and the
    parcels each one covered.
  - `utils/codRemittance.utils.ts` — the ticked totals, the starting fee and date helpers.
- The parcel page shows what the partner collected and whether it has been paid in. "Record an
  update" asks for the cash collected when the update is "Delivered".
- `reliability/` — `BrandReliabilityPage` (`/logistics/reliability`): brands with 3 or more
  delivery problems in the last 30 days. For each brand it shows how many problems, how many hub
  pickups and the share of those that had a problem, a "New to pickup" badge, and the level
  (Watching, Warned, Needs review). The API decides the level; the page header explains the rule.

## Funnel

**User-facing:**

1. Someone with `platform:logistics:manage` opens Logistics → Hubs and adds a hub: address, phone,
   time zone, working days, opening hours, pickup round times, the ready-by cutoff and when the
   delivery partner collects.
2. They can set the number of shelf spots (0 if the hub doesn't number its shelves). Then they
   open "Pickup areas", pick the provinces, districts, municipalities or areas that hub's
   riders cover, and switch off any place inside one that the hub does not reach.
3. Brands with a pickup location in those places are then shown as covered by Outfiqe pickup.
4. Someone with only `platform:logistics:read` sees the hubs but can't change them.
5. Under Riders they invite a rider by email, then, when a contractor comes in, look at the
   original ID and record its type and last 4 characters ("Check ID"), then activate them.
6. Under Bag stickers they make a batch and print the sheet.
7. On the Pickup board they see each brand location with bags marked ready, untick any bag that
   shouldn't go yet, and assign the rest to a rider for a round. The visit then shows under
   "Rider visits" with its progress as the rider scans.
8. Under Delivery partners they add each courier once: the merchant account at the hub, the places
   they deliver to from each hub (a warning lists any coverage gap the change would leave) and
   their status names. Delivery zones, Coverage gaps lists every gap that exists right now, with
   links to fix each kind.
9. When riders bring bags in, "Check in bags" takes a unit count, the pickup code and a new sticker
   per bag. At a hub with shelf spots the screen then says which shelf to put the bag on.
   "Inspect and pack" then shows each order: inspect every bag, then pack the parcel.
   Scanning any bag's sticker there finds its order, or says what is in it.
10. Under Parcels, "To book" lists new parcels: copy our code into the partner's portal, type
    their parcel number back, and print the label. "Hand over" scans each label as their rider
    collects.
11. The partner's daily sheet is uploaded on the partner's page; parcels move on, and the report
    lists any row that couldn't be used and why.
12. When a partner pays in the cash it collected, finance opens Partner cash, picks the partner,
    ticks the parcels the payment covers, checks each fee and records the payment with the bank
    reference. Those parcels leave the list and the payment shows under "Payments received".

**Technical:** `routes/_authenticated.logistics.hubs.tsx` → `HubsPage` → `useHubs` /
`HubFormModal` / `HubPickupCoverageModal` → `hubsApi` → `/api/logistics/admin/hubs` (guarded by
`platformGuards.logisticsRead` / `logisticsManage`).

The other pages follow the same shape: route file → page component → topic hooks → topic API →
`/api/logistics/admin/...`.

`/logistics` redirects to `/logistics/hubs`. The sidebar's
Logistics group is the `logistics` platform nav key, opened by either logistics permission
(`PLATFORM_SECTION_ACCESS` in `@outfiqe/utils`).

## Non-obvious rationale

- Hub pickup and courier delivery coverage are rules on locations at any level, chosen with the
  shared location picker, rather than lists of delivery zones or typed cities. A place can be
  excluded only inside an included one; the API refuses anything else and the modal shows its
  reason. Delivery fees are priced per place in Delivery zones, so coverage, fees and estimates all
  use the same location tree.
- The courier modal always runs the dry run first and only saves directly when it returns no gaps,
  so a courier edit can't silently leave a priced place without delivery. Hub saves go straight
  through and mention any resulting gaps in the success message.
- The Coverage gaps page needs the logistics read permission to load; the Delivery zones section
  inherits its navigation access like Locations does.
- No ID document is uploaded or stored. Staff check the original in person; the app keeps only
  the document type and last 4 characters, plus who checked and when.
- The round start is entered in the staff member's own browser time. Hub staff work at the hub,
  so this matches the hub's time zone in practice; the API stores the exact moment in UTC.
- The sticker sheet leaves out stickers already used, so reprinting a batch never hands hub staff a
  sticker the API would refuse.
