# @outfiqe/components

## Purpose

Composed, cross-app UI widgets that are more than a single design-system primitive but aren't
app-specific — the site/admin header bar, the collapsible sidebar nav, and the notification bell +
panel. Each app wires these into its own layout and supplies the app-local data (API client,
socket connection, route resolver); the widgets themselves own no routing or fetching beyond what's
passed in.

The package is marked `"sideEffects": false` (nothing in it runs on import), so a page only ships
the widgets it uses. Keep it that way: the QR code (`qrcode`) and camera decoder (`jsqr`) are large,
and without the flag they were bundled into every page that showed the notification bell.

## Structure

- `header/` — `HeaderBar` and its condense-on-scroll behavior (`useHeaderCondense`), plus
  `useHeaderHeightVar` (publishes the rendered header height to the `--site-header-height` custom
  property so page content can offset itself under the sticky bar). `styles.ts` holds the two class
  sets the bar swaps between; `HeaderBar` itself is plain `<header>`/`<div>` — see rationale below. Its `floating`
  prop fixes the bar over the page as a see-through box, used where a photo sits behind it.
- `sidebar/` — `Sidebar`, `SidebarSection`, `SidebarNavItemView`, `SidebarSkeleton` (the
  matching auth/nav-loading placeholder each app renders before its sidebar data is ready), and
  their active-trail/expanded-group/collapse state (`activeTrail.ts`, `useExpandedGroups.ts`,
  `useSidebarCollapse.ts`). The
  `SidebarNavigationAdapter` an app passes carries `pathname` + `isActive` and either lets the
  widget render a plain `<a>` that calls `navigate(href)` on click, or supplies a `LinkComponent`
  the widget renders instead (see rationale below). An app served under a base path (admin at `/admin`) passes `toLinkHref`, so a row opened in a new tab has the full address. Every nav row's `<li>` carries
  `data-sidebar-item-id` set to the item's `id`, so other UI can point at a specific row without
  depending on its label or href — used by the guided tours in both `apps/web`'s and
  `apps/admin`'s own `features/product-tour`. An item can carry an optional `badge` (a short
  label such as "Pro", shown only while the sidebar is expanded). `isLocked` marks a row the viewer
  cannot use yet: it stays a normal link, gains a lock icon (not on a row with nested items) and says
  "locked" to screen readers and in the collapsed rail's title. The top card lays out as one row
  (`header` on the left, the collapse toggle on the right) with an optional `toolbar` slot below it
  at the card's full width; the toolbar is hidden while the sidebar is collapsed. By default the rail
  sticks under the page header; `fillContainer` (also on `SidebarSkeleton`) makes it fill a parent of
  fixed height instead, such as a drawer, with the sections as the only scrolling area and rows at
  least 44px tall.
- `brand-dashboard/` — the one design for everything a brand owner sees twice: in the workspace (`apps/admin`) and in the brand account on the main site (`apps/web`). It holds product cards and the product detail, the "Who is it for?" field with its reminder and labelling window (`BrandProductAudienceReminder` loads and saves the labels itself, through the API client each app passes in), the fabric stretch and height/weight range fields, rows for orders, discounts, returns and sales, earnings tiles, the pickup location card and its add/edit form (each app passes its own place picker), the size standard card, editor and form window (the editor saves itself through the API client each app passes in; `useSizeStandardDraft` holds its state), tag review cards, filters and decline dialog, and the overview list card, plus their labels, status wording and page copy. Apart from that reminder and the size standard editor, the components only draw: each app keeps its own data fetching, permissions and dialogs and passes in `href`s and callbacks. An action whose callback is missing is not shown, which is how a staff role's limits reach the screen. Each app also passes its own `LinkComponent` and `ImageComponent` (`BrandPlatformComponents`), because the main site uses Next.js links and images and the workspace does not. Change a brand page's look here, never in one app only.
- `record-list/` — the one design for every page that lists records people work through: brand pages, the CRM and Outfiqe staff pages.
  - `RecordToolbar` holds the search box and filters and stays in view while a long list scrolls (from the `sm` width up). `RecordFilterChips` draws one group of filters, with an optional count per filter.
  - `RecordList` handles loading, error with "Try again", empty, the loaded count and "Load more", so a page only supplies its records and `renderRecord`. A page whose records belong in a table passes `renderRecords` instead, keeps its own `loadingPlaceholder`, and gives `totalCount` when it is paged by page number.
  - `RecordRow` draws one record: optional photo, title, details, statuses, actions and a footer. It opens a page through `href` + `LinkComponent`, or a dialog through `onOpen` + `openLabel`. `BrandListRow` is this row with a product photo.
  - `StatusBadge` and `recordStatus.constants.ts` hold status wording and colours. Add a status map there when two pages show the same record; never repeat one in a page.
- `qr-code/` — `QrCode`, an accessible SVG of a QR code built straight from the `qrcode` library's module matrix (`buildQrMatrix`, with the standard four-module quiet zone). Drawing it synchronously means it renders on the server and prints cleanly, with no canvas or data URL. The brand's pickup code (`apps/web`) and the hub's bag tags and parcel labels (`apps/admin`) use it.
- `pickup-slip/` — `PickupSlipSheet`, the printable slip a brand puts on or in a bag Outfiqe collects (order label, pickup code and QR, contents). Props only; each app loads the shipment, handles its states and owns the Print button. `apps/web` and `apps/admin` both print it.
- `qr-scanner/` — `QrScanner` (camera view + a "type the code" box) and `useQrScanner` (the camera and decode loop it is built on). It opens the rear camera with `getUserMedia`, reads a frame every 250 ms with the browser's own `BarcodeDetector` when it supports QR codes, and otherwise draws the frame to a hidden canvas and decodes it with `jsqr` (`qrScanner.utils.ts`, `createQrFrameDecoder`). The same code seen again within 2.5 seconds is reported once. A refused or missing camera shows a message and leaves the typed box, so scanning never blocks the job. The camera itself lives in `QrCameraView`, so it starts when that view mounts and stops when it unmounts. `cameraStartMode` (`QR_CAMERA_START_MODE`) picks when that happens: `AUTOMATIC` (the default, for the rider app, where every scan is a camera scan) starts it straight away; `ON_REQUEST` (the admin hub pages, used on laptops with a USB scanner) keeps it off behind a **Scan with camera** button, with **Turn off camera** to stop it. The typed box works in both modes, and a USB barcode scanner types into it. `BarcodeDetector` isn't in TypeScript's DOM types yet, so `qrScanner.types.ts` declares the small part used. The pages that use it must be served with `Permissions-Policy: camera=(self)`; `apps/web` does this for `/rider` and `/admin` only. First consumer: the rider's collection scans in `apps/web/src/features/rider`.
- `size-chart/` — `SizeChartTable` (a product's sizes with the height and weight range the brand set for each, built on the design-system `Table`, with an optional `highlightedSizeId` for the recommended size) and `StretchBadge` ("Stretchable fabric" / "Non-stretch fabric", nothing when the brand hasn't said). `apps/web`'s product page and `apps/admin`'s product review both show a brand's size chart, so it lives here rather than in either app.
- `photo-upload/` — choosing, cropping and uploading photos, used by the product, post and outfit
  photo forms in `apps/web` and by the product forms in `apps/admin`.
  - `usePendingPhotos` holds the chosen photos with each one's crop and zoom. Photos already saved
    are seeded by URL and are never cropped again. It releases the preview addresses it created
    when the form using it unmounts, after a tick, so React's strict-mode double effect run keeps
    them.
  - `resolvePendingPhotoAssets(photos, defaultMimeType, uploadPhotos)` crops the new photos,
    uploads them through the function the app passes in, and returns `urls` and `imageAssetIds` in
    the same order. Saved photos come back with a `null` asset id.
  - `PhotoCropPane` (crop area, add and remove) and `PendingPhotoThumbnailRail` (switch between
    photos or remove one, shown from two photos up).
  - `heicImage.ts` converts HEIC photos to JPEG. The decoder (`heic-to/csp`) is large, so it is
    loaded only when a HEIC file is chosen. Code that only needs this imports
    `@outfiqe/components/heic-image`, which pulls in no React.
  - `photoUpload.constants.ts` — the product photo aspect ratio and crop box.
- `kanban/` — `KanbanBoardSkeleton` (same column width, border and card styling as the real board, for the loading state) and `KanbanBoard<TCard>`, a generic pipeline board: `columns` + `cards` +
  `renderCard` + `onCardMove(cardId, toColumnId)`. Cards move two ways, both keyboard-accessible —
  native HTML5 drag-and-drop and a "Move to" `<select>` on every card — so it needs **no
  drag-and-drop library dependency** (a deliberate call for an internal-tool board; revisit if a
  richer DnD interaction is ever required). First consumer: `apps/admin`'s CRM Pipeline page.
  The board takes its own `disabled` prop rather than expecting the consumer to withhold
  `onCardMove` — it turns off `draggable`, the "Move to" `<select>`, and the drag-over highlight
  together, and `moveCard` itself no-ops while disabled as a second guard against a stray native
  drag event. `apps/admin`'s `PipelinePage` passes `disabled={!canWriteDeals || moveDeal.isPending}`:
  the same prop covers both "this viewer can't move deals at all" (a real permission gap found in
  a QA audit — the board previously rendered fully interactive for `deals:read`-only viewers, whose
  move attempt the server correctly rejected but the UI never explained) and "a move request for
  this card is already in flight" (preventing two overlapping drags from resolving out of order and
  silently overwriting each other, since the board has no optimistic local state of its own — it
  always renders straight from the `deals` query cache).
- `notifications/` — the shared notification bell UI, reused by `apps/web`'s
  `SiteNotificationBell` and `apps/admin`'s `AdminNotificationBell` (each app supplies its own
  `NotificationsApi`, socket, and `type -> route` resolver — see those features' own READMEs):
  - `NotificationBell.tsx` — the header icon + unread badge + popover trigger. Owns its own
    `unreadCount` react-query fetch independent of the panel's queries below. Its optional
    `acceptsNotification` prop is passed to `useNotificationSocket` and also keeps the screen-reader
    announcement quiet for notifications this bell doesn't show.
  - `useNotificationSocket.test.tsx` — tests for `@outfiqe/hooks`' `useNotificationSocket` cache
    updates. They live here because `packages/hooks` has no test runner of its own, and this
    package is where the hook is used.
  - `NotificationPanel.tsx` — the open popover's list: infinite-scroll feed, mark-read/mark-all-read.
  - `NotificationRow.tsx` / `NotificationAvatar.tsx` — one notification row and its actor avatar
    (or avatar stack, for a grouped notification).
  - `NotificationPreferencesView.tsx` — the per-type mute toggle list.
  - `resolveNotificationMessage.ts` / `notificationTypeLabels.ts` / `formatNotificationTimestamp.ts`
    — pure formatting helpers: the row's display text, its type label, and its relative timestamp
    (`"2m"` / `"3h"` / `"Aug 20"`).
- `pnpm typecheck` (`tsc --noEmit`) checks the whole package, tests included. The apps only
  typecheck the files they import, so test files here were never checked before.
- `testing/setup.tsx` — vitest jsdom setup for this package's own component tests (`jest-dom`
  matchers, RTL `cleanup`, and a `ResizeObserver` stub). Unlike a plain stub, this one keeps a
  registry of the observer callbacks so a test can drive them: `triggerResizeObservers()` fires
  every live observer, `waitForAnimationFrame()` awaits the `requestAnimationFrame` those callbacks
  are coalesced into, and `stubElementHeight()` gives jsdom (which measures everything as `0`) a
  real height to report. Wired by `vitest.config.ts` (a single `unit` project); run with
  `pnpm --filter @outfiqe/components test`.

## Non-obvious rationale

- **`HeaderBar` no longer uses `framer-motion`, and this package no longer depends on it — the repo
  now has no `framer-motion` anywhere.** The condense/expand motion used to be two nested
  `motion.*` elements with `layout` and a spring, i.e. a FLIP animation driven by a per-frame
  `requestAnimationFrame` loop in JS. Everything that actually changes between the two states is a
  plain animatable CSS property — `max-width` (`max-w-7xl` ↔ `max-w-5xl`), `padding` on both the
  wrapper and the bar, plus the background and border the bar was already transitioning — so the
  motion is now a CSS `transition` the browser owns, in the same spirit as the `vaul` switch
  described in `design-system/README.md`. No library, no JS animation loop.
- **`box-shadow` is not in the transitioned property list, and the bar carries `[contain:layout]`.**
  `max-width`/`padding` are layout properties, so the browser re-lays-out the bar's contents on every
  frame of the 300ms condense regardless; `[contain:layout]` keeps that per-frame work from
  invalidating the rest of the page below the sticky header. `box-shadow` (`shadow-none` ↔
  `shadow-lg`) is a per-frame _paint_ of a blurred shadow on top of that, and on a mid device or a
  high-refresh panel it was the difference between a smooth condense and a stuttering one — so the
  shadow now snaps at the threshold instead of transitioning, which is imperceptible next to the
  bar simultaneously pulling in from the edges and rounding.
- **A transform-based FLIP would have been the wrong replacement here, despite being the direct
  analogue of what `framer-motion` was doing.** FLIP animates geometry with `scale`, which distorts
  everything inside the box — the logo and nav text would visibly squash during a 64rem ↔ 80rem
  width change. `framer-motion` hid that by counter-scaling children (which is why both the
  `<header>` and the inner bar had to be `motion` elements with `layout`). Transitioning the real
  layout properties avoids the distortion problem entirely rather than correcting for it.
- **`useHeaderCondense` still uses `useState`, deliberately.** `SiteHeader` doesn't only style on
  this flag — it _unmounts_ the secondary link nav when condensed and scales the logo, and a
  subtree cannot be unmounted by toggling a class from a ref. The state is also not a scroll-time
  cost: the hook writes `window.scrollY > threshold`, so React bails out of re-rendering while the
  boolean is unchanged and only re-renders on an actual threshold crossing — exactly when the DOM
  has to change anyway. The `requestAnimationFrame` throttle in that hook keeps the scroll listener
  itself off the main-thread critical path.
- **This package owns a vitest project now.** It previously had only a `lint` script and was tested
  transitively through the apps. Dropping `framer-motion` moved the header's condense motion into
  this package's own class sets and CSS transitions, and the height-var effect into a hook here, so
  that behaviour needed colocated tests rather than app-level coverage. Mirrors
  `packages/design-system`'s setup (same `unit` project shape, same 80% thresholds).
  Coverage counts every file under `src/`, so a new component needs its own tests.
- **`NotificationBell` sizes its icon from the trigger (`[&_svg]:size-6 lg:[&_svg]:size-5`), not from
  the `<Bell />` element.** A `size-*` class on an icon inside a design-system `Button` is dead —
  `Button`'s own `[&_svg]:size-4` is a higher-specificity descendant rule that wins. See
  `design-system/README.md` for the full explanation. The trigger is also `size-11` below `lg`
  (44px, the minimum comfortable touch target) and relaxes to the standard `size-10` on desktop.
- **`useHeaderHeightVar` is ref-only, with no state, on purpose.** It runs a `ResizeObserver` whose
  callback is `requestAnimationFrame`-coalesced and writes the measured height straight to a CSS
  custom property on `<html>`. Putting that number in React state would re-render the whole header
  subtree on every resize frame to produce a value only CSS consumes.

**`NotificationBell`'s `unreadCount` query is independent of `NotificationPanel`'s own feed query**,
even though both eventually read the same server state. They share a query key
(`NOTIFICATIONS_UNREAD_COUNT_QUERY_KEY`), so react-query dedupes the actual fetch — the split exists
so the badge count stays live and correct even while the panel itself is closed or unmounted, not
just while it's open.

**`useExpandedGroups` only clears a group's manual expand/collapse override when that specific
group's active-trail membership actually flips, not on every navigation.** It used to reset every
override the instant `pathname` changed at all, on the theory that a fresh page means a fresh
slate. In practice this fired on literally any click — including a click to a sibling item inside
the same still-active group — so a group you'd deliberately opened via its chevron would snap shut
the moment you clicked anything else in the sidebar, and the group that became newly active would
snap open at the same instant, visibly jolting every item between/below them for a frame. Fixed by
diffing the active-trail `Set` before and after a navigation and clearing overrides only for the
ids whose trail membership changed — a group that's neither entered nor left the active trail keeps
whatever expand/collapse state the user last chose for it.

**The sidebar rail (`railClass`) carries `overflow-hidden` alongside its `max-h`/`min-h-0`.** The
sections wrapper (`sectionsScrollClass`) scrolls as one `overflow-y-auto` column, so every section
keeps its full height instead of scrolling inside itself, but a `max-height`-clamped flex column
whose content is taller than the clamp still contributes that hidden overflow to the _document's_
scrollable height when the rail itself is `overflow: visible`. On a page with little main content
that showed up as hundreds of pixels of empty scroll past the end of the page (worst on `apps/admin`,
whose Platform nav is long). Clipping the rail keeps the document's scroll height equal to the actual
content height; the sections wrapper is still the thing that scrolls.

**The sidebar's optional `LinkComponent` exists so an app can hand the widget its framework's own
link.** The default `<a onClick={navigate}>` path derives the active highlight purely from
`pathname`, so the highlight only moves once the router commits the new route — on Next's App
Router that waits for a server round-trip and feels laggy. When an adapter supplies `LinkComponent`,
`SidebarNavItemView` renders it instead (no `preventDefault`/`navigate`), passing the committed
active flags plus the resolved class tokens; the app-side component then owns an optimistic pending
highlight. `apps/web`'s `DashboardSidebarLink` does exactly this with a `next/link` wrapper plus
`useLinkStatus`. `apps/admin` passes no `LinkComponent` and keeps the plain-anchor path.

`SidebarNavItemView` passes `prefetch={false}` to `LinkComponent`. A dashboard sidebar holds every
tab of a section at once and each tab is a dynamic, auth-gated route, so the default viewport
prefetch fires a full server render for every tab the moment the shell mounts. `prefetch={false}`
drops that on-mount stampede while `next/link` still warms a route on hover/touch, so an intended
tab switch stays instant.

Hover/touch alone still leaves a cold tap unwarmed — a touch tap gives the route far less lead
time than a mouse hover does, and any click at all reaches a tab that's never been visited yet
with zero warning. `apps/web`'s `useIdlePrefetchSidebarLinks`
(`apps/web/src/components/useIdlePrefetchSidebarLinks.ts`) closes that gap without reintroducing
the stampede: once the current page is idle (`requestIdleCallback`, staggered a few hundred ms
apart per link), it calls `router.prefetch` on every sidebar destination in the background. By the
time a real click lands, every tab is already warm, and the staggering means the browser never
sees a burst of N simultaneous prefetch requests the way an eager on-mount `prefetch={true}` would
produce.
