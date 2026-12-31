# outfit-build

## Purpose

The web side of Outfit Build: My Builds, the live build board, the build card inside chats, and
the view of a locked build for the people it was shared with. Everything here is in English and
Nepali (see `../../i18n`), prices are written `Rs. 240,000` and times in Nepal time.
The whole feature sits behind the `outfit_builder` flag on the API.

## Structure

The feature is split into topic folders, each with the usual layer folders inside (`api/`,
`components/`, `hooks/`, `utils/`, `constants/`). Code several topics share stays in the feature
root's own layer folders.

- Feature root — `api/outfitApi.ts`, `api/outfitSchemas.ts` (the `/api/outfits` client and zod
  schemas for every response; every write sends the build version it last saw
  (`X-Outfit-Version`) and a fresh `Idempotency-Key`), `hooks/outfitQueryKeys.ts`,
  `hooks/useBuyFromBuild.ts`, `components/BuildCardMessage.tsx` (the card a chat shows for a build
  started in it; it loads the build live), `components/BuildCoverGrid.tsx` (the picture area of a
  build card: the cover photos, or the first three items with "+N items"; used by
  `BuildSummaryCard` and `PublicBuildCardView`), `components/BuyBuildPanel.tsx`,
  `components/PersonAvatar.tsx` (amounts use `formatRupeeAmount` from `@outfiqe/utils`, Nepal time comes from `@/shared/lib/nepalFormatting`) and
  `testing/outfitFixtures.ts`.
- `board/` — the live build board.
  - `hooks/useOutfit` — the build (`["outfit", id]`), either the live board or the published version.
  - `hooks/useOutfitWrites` — `runWrite(send, applyChange)`: writes go out one at a time, each
    applies its change to the cached board straight away and rolls it back if the server refuses.
    A version conflict refetches the board and says who changed it ("Board updated by Sita,
    showing latest"); other refusals are explained by error code in the viewer's language.
  - `hooks/useOutfitLiveSync` — joins the build's socket room, asks to catch up after every
    (re)connect, refetches when `outfit:updated` announces a newer version, and reports
    "Reconnecting…" and removal from the build.
  - `hooks/useSlotProductSearch` (product search filtered to a slot's garment types and to items in
    stock), `hooks/useReplacementSuggestions`.
  - `components/BuildPage` — loads a build and shows `BuildBoard` or `PublishedBuildView`.
  - `components/BuildBoard` — `BoardHeader` (title, status, visibility, open chat), `BoardActions` as a toolbar,
    `BudgetBar`, then tabs (`board/constants/boardTabs.ts`): **Outfit** (the `SlotCard` grid with
    `ProductFinderPanel` beside it on wide screens), **People** (`BoardPeople`), **Photos**
    (`BoardPhotosPanel`, only while photos are switched on) and **Buy & drop** (`BuyBuildPanel`,
    `PostAsLookPanel`, offers). Also the picker and modals. Wraps everything in a dnd-kit
    `DndContext`. Placing, replacing, removing and dropping items, and the open picker, live in
    `useBoardItemPlacement`.
  - `components/SlotCard` — one slot: its items (image, price, stock in words, who added it) and
    empty places to tap. It is also the drop target when dragging.
  - `components/ProductPickerModal` — tap a slot → search products of that slot's garment types →
    tap one.
  - `components/ProductFinderPanel` — draggable search results beside the slots on extra-wide
    screens (`xl`); on smaller screens people add items by tapping a slot instead.
  - `components/InviteEditorsModal`, `VisibilityModal`, `BoardSettingsModal` — owner tools; people
    are picked with the messaging `ContactPicker`.
  - `components/BoardPhotosPanel` and `AddBuildPhotosModal` — build photos on the board (see
    "Photos" below).
  - `components/AvailabilityLabel`, `BudgetBar`, `ReconnectingBanner`, `BoardPeople`.
  - `utils/outfitBoardRules.ts` (the shared slot rules from `@outfiqe/utils`, run before a request
    is sent, and the instant local board changes), `utils/toOutfitProduct.ts`.
- `my-builds/` — `components/MyBuildsPage` (My builds / Shared with me tabs, New build,
  empty/loading/error states, and a "coming soon" state while the flag is off),
  `components/ProfileBuildsTabs`, `components/BuildSummaryCard`, `hooks/useMyBuilds` (with
  `useBuildsSharedWithMe`).
- `publishing/` — posting a locked build as a look: `PostAsLookPanel`, `PublishLookModal`,
  `PublishedBuildView`, `hooks/useBuildLook`.
- `public-builds/` — the public builds feed and a public build's page: `PublicBuildsFeed`,
  `PublicBuildCardView`, `PublicBuildFiltersBar`, `PublicBuildDetailView`, `BuildDetailModal`,
  `PublicBuildPage`, `PublicBuildPhotos` (the photo and try-on galleries on a shared or public
  build, with a report button on each photo), `api/getPublicBuildServer.ts`,
  `utils/publicBuildFilters.ts`.
- `social/` — likes, saves and comments on a locked build: `SocialBuildView`, `BuildReactionsBar`,
  `BuildComments`, `hooks/useBuildSocial`, `api/outfitSocialApi.ts`, `api/outfitSocialSchemas.ts`.

Routes: `app/(dashboard)/builds/page.tsx` (My Builds, signed in only) and
`app/builds/[outfitId]/page.tsx` (a build), each with a `loading.tsx` skeleton. Every tab group in
this feature keeps its tab in the URL as `?tab=` through `@/shared/hooks/useTabSearchParam`: My
Builds (`mine`, `shared`), the board (`outfit`, `people`, `photos`, `buy-and-drop`) and the profile
Builds tab (`drops` or `products`, and `builds`), so a link or a refresh opens the same tab. The build page shows a signed-in person their board, or the locked version with likes,
saves and comments (`SocialBuildView`). A signed-out visitor sees a public build server-rendered
(`PublicBuildPage`, loaded by `public-builds/api/getPublicBuildServer.ts`) with its own title, description and
image for search engines and shared links. Anything else sends them to sign in. Only public builds
are indexed.

Builds in public (`social/api/outfitSocialApi.ts`, `social/api/outfitSocialSchemas.ts`, `social/hooks/useBuildSocial.ts`):

- `PublicBuildsFeed` — filters (`PublicBuildFiltersBar`: one toolbar of a Style menu, a Price
  menu, an "everything in stock" chip, a clear button and a Sort menu for newest, most cheriqed, or
  price either way; the menus are the design system's `FilterMenu`, so a picked value shows in the
  pill and the whole bar stays on one line), a grid of `PublicBuildCardView`s, infinite scroll,
  loading and error states, an empty state that says when the filters are the reason and offers to
  clear them (the sort order is kept), and the `BuildDetailModal` pop-up. The filters live in the
  URL (`?style=festive&price=5k-10k&inStock=true&sort=price-low`, defaults left out), so a link or a
  refresh shows the same feed; the profile Builds tab shows no filters and ignores them. The price
  ranges, the clear rules and reading and writing the URL live in `public-builds/utils/publicBuildFilters.ts`;
  each range stops one rupee below the next so a build never falls in two. Shown on Explore's Builds tab and, through `ProfileBuildsTabs`, as a
  Builds tab on creator profiles (builds they contributed to) and brand profiles (builds using
  their products). Both only while `outfit_public_feed` is on for the viewer.
- `PublicBuildDetailView` — the locked items with live stock, contributors linking to their
  profiles, `BuildReactionsBar` (like and save, updated at once in every cached copy and rolled
  back on failure), report, and `BuildComments` (one level of replies, delete your own, report
  others'). Used by the pop-up, the public page and `SocialBuildView`.

Ways in from the rest of the app:

- The dashboard nav (`components/useDashboardNav.ts`) shows My Builds right after Overview, only
  when `useFeatureFlag("outfit_builder")` (`shared/hooks/useFeatureFlag.ts`, backed by
  `GET /api/feature-flags/mine`) says the feature is on for this person.
- Chats render messages of kind `OUTFIT_CARD` with `BuildCardMessage` (`messaging/MessageThread`).
  It imports the component file directly, not this feature's `index.ts`, because this feature
  already imports `ContactPicker` from messaging.
- The board's `lastLockedVersion` tells `VisibilityModal` whether the build has ever been locked,
  so a board reopened after a lock can still be shared as the version that was locked.
- Who a build was sent to: with Shared picked, `VisibilityModal` shows `ShareRecipientsList`
  under the contact picker. It pages through `GET /api/outfits/:id/shares`
  (`board/hooks/useShareRecipients.ts`, owner only) and each person has a "Stop sharing" button,
  a normal board write (`outfitApi.removeShare` → `DELETE /api/outfits/:id/shares/:userId`). The
  list reloads after a removal and after sending the build to more people.
- Sold-out items: the board shows a banner counting them, and each one gets a visible "Swap"
  button. The API also reports a product that stopped being sold (rejected, deleted, or its
  brand suspended) as `OUT_OF_STOCK`, so it gets the same banner and Swap button. Swapping opens `ProductPickerModal` with "Similar and in stock" suggestions from
  `useReplacementSuggestions` (`GET /api/outfits/:id/slots/:slotKey/positions/:position/replacements`)
  above the normal search. `useOutfitLiveSync` refetches the board on
  `outfit:availability-changed`, so an item selling out shows up without a reload.
- Posting as a look: on a locked build, `PostAsLookPanel` (in the board's side column) shows
  creators who are on the build a "Drop as a look" button. `PublishLookModal` reuses the creator
  photo cropper and upload (`../creator-dashboard/components/PostModal.constants`,
  `PhotoCropPane`, `usePendingPhotos`), prefills the caption with the build's name and each
  item's size from `useMySizeByProductId`, and sends `POST /api/outfits/:id/look`
  (`publishing/hooks/useBuildLook.ts`). Afterwards the panel links to the look; when a newer version has
  been locked since, it offers "Drop the new version".
- Sizes: `SlotCard` labels each item with the size that fits the person (`hooks/useMySizeByProductId.ts`),
  using `describeSizeFit` in `board/utils/outfitBoardRules.ts`. That size is worked out per product by
  `toMySizeByProductId` (same file), which runs `recommendFitSize` on the item's own size chart with the
  person's measurements (`useShopperMeasurements` from `../size-fit`). Sizes differ between brands,
  so a saved label per kind of clothing would be wrong; an item without a chart shows no size hint.
- Buying: `BuyBuildPanel` appears on a locked board (items from `toBuyableBuildItems`, sizes
  prefilled with the size that fits the person, but only when that size is in stock) and under a
  shared or public build (`PublicBuildDetailView`, sizes from `GET /api/outfits/:id/public`). The
  panel keeps only what the shopper changes; an item they haven't touched follows the suggested
  size live, so a size that loads after the panel opens still fills in, and a size they picked
  themselves is never replaced. Each item has a tick and a size picker; sold-out sizes can't be
  picked. "Buy the full set" sends every item with a size,
  "Add the ticked items" sends only the ticked ones (`hooks/useBuyFromBuild.ts` →
  `POST /api/outfits/:id/cart`, then the bag query is refreshed). The panel then says how many
  items were added, links to the bag, and lists anything left out with the reason. Signed-out
  visitors get a sign-in link; brand and staff accounts don't see the panel.
- Staff and rider accounts (`isWorkAccount`) can read public builds but get no like, stash, comment,
  reply or report controls, and no "New build" button; the API refuses the same actions.
- Photos (while `outfit_photos` is on): `BoardPhotosPanel` in the board's side column shows the
  build's photos, lets members add more through `AddBuildPhotosModal` (the same cropper and
  `resolvePendingPhotoAssets` upload as posting a look, then `outfitApi.addPhotos`), lets the
  uploader or the owner remove one, and lets the owner star photos as covers in order. While
  `outfit_try_on` is on, try-on photos have their own gallery and button. The board's `limits`
  say how many photos are left. `PublishLookModal` starts with the build's cover photos, which
  the creator can keep or remove.
- Saving a board change: `useOutfitWrites().runWrite` resolves to whether the server took the
  change, so `AddBuildPhotosModal`, `InviteEditorsModal`, `VisibilityModal` and
  `BoardSettingsModal` stay open, with what was entered, when it is refused.

## Funnel

**User-facing**: from My Builds, tap New build. Tap an empty slot to pick a product (or drag one
from the side panel on a computer), invite people, and everyone taps "I'm happy". The owner locks
the build and chooses who can see it. Changes by others appear live; if two people change the
board at once, the loser's change is undone and they're told who got there first.

**Technical**: component → `useOutfitWrites` / `useOutfit` → `outfitApi` → `/api/outfits` →
`apps/api/src/modules/outfits`. Live: socket `outfit:updated` / `outfit:sync-result` →
`useOutfitLiveSync` → react-query invalidation → `outfitApi.get`.

## Non-obvious rationale

- **My Builds lives in the `(dashboard)` group, a single build doesn't.** `/builds` is signed-in
  only, so it sits in `app/(dashboard)/builds` with Offers and the rest of the sidebar. Moving
  between them keeps the frame mounted and shows the page's `loading.tsx` skeleton at once, instead
  of leaving the previous page on screen while a different layout loads. `/builds/<id>` can't move
  there: it is also the public, indexable page for a shared build, and the dashboard layout marks
  every page `noindex` and expects a session. So `app/builds/[outfitId]/layout.tsx` decides for itself:
  `DashboardShell` for someone who is part of the build (`board/api/isBuildMemberServer.ts`, which
  asks `GET /api/outfits/:id` and looks for the live board view), and the normal site layout for
  everyone else, signed in or not. Someone browsing another person's build is shopping, so they
  stay in the site, not their dashboard.
- **Lists and pages decide "loading" with react-query's `isPending`, not `isLoading`.** These
  components are server-rendered first, and on the server a query never fetches, so `isLoading`
  is false there. Using it put the empty state ("No builds yet") into the server HTML, which
  flashed on every refresh before the real data arrived. `isPending` is true until there is data,
  so the server and the first client paint show the skeleton instead. A query that is switched off
  on purpose (`PostAsLookPanel` when you can't post) returns before the skeleton is drawn, so it
  never shows one forever.
- **Tab switches write the URL with `history.replaceState`, not `router.replace`.** On the build
  page `router.replace` would re-run the server page (its session check and metadata fetch) on
  every tab click. `replaceState` keeps `useSearchParams` in sync without that, the same reason the
  creator profile uses it for `?look=`. The state passed to `replaceState` must be `null`
  (`shared/lib/replaceUrlSearchParams.ts`): Next skips its URL sync when it is handed its own
  history state (anything carrying `__NA`), so passing `window.history.state` changed the address
  bar but not `useSearchParams`, and the chosen tab snapped back to the default once the pending
  highlight expired. The hook also highlights the new tab at once through
  `usePendingSelection`, like Explore's tabs.
- **The board is split into tabs so it fits on one screen.** Everything used to sit in one long
  right-hand column (finder, people, actions, photos, drop as look, buy, offers), so editing meant
  a lot of scrolling. The actions are now a toolbar above the tabs, so lock, unlock, "I'm happy",
  who can see it and settings are always in reach.
- **Writes are queued, not fired in parallel.** Each write carries the version it expects. Two
  writes sent at once from the same screen would make the second one conflict with the first, so
  the hook sends them one after another, each with the version the previous one returned.
- **Live events only say "version N now".** The board refetches instead of patching itself from
  the event, so a missed event can never leave a stale board on screen.
- **Rules are checked twice.** The same slot rules the API enforces run in the browser first, so
  "shoes don't go in Top" is explained instantly without a round trip; the server still decides.
- **A locked version can end up crediting nobody.** People who leave a build come off the
  credit of every version (see the API README), so a build made by one person who then hands it
  over and leaves still shows its last locked version with an empty `contributors` list. The card
  hides its "By" line, the build views drop the "Built by" list, and the page description leaves
  out "put together by", instead of printing a byline with no names.
- **Tap first, drag second.** Every action works by tapping (and so by keyboard); dragging from
  the desktop side panel is an extra, using dnd-kit's pointer and keyboard sensors.

**Archiving or leaving a build goes back to My Builds.** Both ask first in the shared `ConfirmModal`, then `BuildBoard` shows a confirmation and sends the person to `/builds`, because the board has nothing left for them to do. Anyone who opens an archived build by its link sees a note explaining why it can't be changed.

**The back link on the board is for people on the build.** It shows for owners and editors, whose My Builds page lists it. Someone only viewing a shared build has no list to go back to, so `myRole === "VIEWER"` hides it, and the public build views never show it.

**The build pop-up keeps one height while it loads.** Without that it grew twice as the build and then its images arrived, which moved everything under the cursor. `BuildDetailModal` has a fixed height and takes its first title from the card that was clicked. A short build leaves empty space at the bottom, which is the accepted cost.

**`PublicBuildsFeed` takes the Explore `layout`.** List shows one wide column using the same width as the post list, so Grid and List behave the same on every Explore tab.
