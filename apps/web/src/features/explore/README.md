# explore

## Purpose

The public social feed: browsing posts (looks), liking/saving/commenting, following creators, and viewing a single post in detail. Owns the post-card/post-detail UI that other features (`creator-profile`, `saved posts`) reuse rather than rebuild.

## Structure

The feature is split into topic folders, each with the usual layer folders inside (`api/`, `components/`, `hooks/`, `utils/`, `constants/`, `schemas/`). Code several topics share stays in the feature root's own layer folders.

- Feature root — the explore sidebar and its nav, the Add post button, the header backdrop, `useExploreAuthGate`, shared constants and the offline like/save/follow handlers.
- `feed/` — the feed itself: tabs, infinite loading, trending tags, live updates and the feed caches.
- `posts/` — one post: the card, grid tile, carousel, detail modal, likes, saves, views, reports and saved posts.
- `comments/` — comment threads, replies and their cache updates.
- `suggestions/` — suggested creators and following them.

Files:

- `feed/components/ExploreFeed.tsx` — the `/explore` page: filter tabs (For You / Following / a trending tag), infinite-scroll feed, sidebar, and live updates via socket. Tab/layout state lives in the URL but is highlighted optimistically via `usePendingSelection` — see "Tab and layout switches highlight optimistically" below. Supports two layouts — List renders `PostCard`; Grid (the default) renders the lighter `PostGridCard` in a `react-masonry-css` grid (`EXPLORE_GRID_BREAKPOINT_COLUMNS`) — see "Grid layout is masonry, not CSS grid" below. Its first page is server-rendered — see "First feed page is server-rendered" below.
- `posts/components/PostCard.tsx` — one feed card (List layout): header, photo carousel, tagged-product pills, caption, like/comment/save row, and an inline expandable comments section.
- `posts/components/PostGridCard.tsx` — one grid tile (Grid layout): just the image (with a stack icon if the post has multiple photos) and a static two-line clamped caption below it — no header/actions/comments and no interactive "see more", since tapping the tile opens the full `PostDetailModal` with the whole caption. The caption area holds a fixed two-line height so a short or missing caption never shifts the tiles below it. Deliberately lighter than `PostCard` so two columns fit comfortably on a phone screen. Its image pane's aspect ratio comes from the post's own `layout` (`POST_LAYOUT_ASPECT`, `@outfiqe/utils`) rather than a fixed `4/5`, and its wrapper carries its own `mb-4` since a masonry column has no `gap` of its own to fall back on.
- `posts/components/PostDetailModal.tsx` — the modal opened when a post's image is clicked (from the feed, saved posts, or a creator's profile grid). Two-pane layout: a fixed photo pane on the left, and a scrollable pane on the right (creator header, tags, caption, actions, comments) — same shape as `PostCard`'s content, just side-by-side with the image instead of stacked below it. Every photo sits on its own blur placeholder (`post.photos[i].lqip`, passed to `PostCarousel` as `placeholderLqips`) until the larger modal-size file loads � a tiny real JPEG painted as the frame's background, not a CSS blur filter. On screens from `sm` up the photo pane is exactly the post's layout aspect (`POST_LAYOUT_ASPECT`) at every viewport: the row sets `--post-photo-aspect` and a `--post-photo-height` capped by the viewport height, by the viewport width minus the 26rem detail pane, and by the height at which the pane is no wider than a Square one would be, so a Landscape (1.91:1) post is never wider than a Square one and no photo shows bars. The pane gets an explicit width (height times aspect) rather than `aspect-ratio`, because the modal is `sm:w-fit` and an aspect ratio against a percentage height collapses under intrinsic sizing. The pane does not resize while swiping, since the API guarantees every photo matches the post's layout. On phones the layout stacks and the photo shows at full width in its shape.
- `posts/components/PostCardHeader.tsx`, `PostCarousel.tsx`, `PostCarouselControls.tsx`, `PostCaption.tsx`, `PostActionsRow.tsx`, `PostTagPill.tsx`, `PostCommentsSection.tsx` — the building blocks shared by `PostCard` and `PostDetailModal`.
- `comments/components/CommentThread.tsx` — one top-level comment plus its replies: the inline reply preview, "View N replies"/"Load more replies" expansion, the Reply toggle, and the reply composer. One instance per comment, each owning its own expand/collapse and pagination state via `useCommentReplies` — see "Real-time comments and replies" below.
- `posts/components/SavedPostsGrid.tsx` — the saved-posts view: a masonry grid of `PostCard`s that also opens `PostDetailModal` on click.
- `components/AddPostButton.tsx` — floating action button that opens `creator-dashboard`'s `PostModal` (cross-feature import — this feature displays posts, `creator-dashboard` owns creating/editing them).
- `components/Sidebar.tsx`, `ExploreSidebarNav.tsx`, `HeaderBackdrop.tsx`, `FeedFilterTabs.tsx`, `PostCardSkeleton.tsx` — the rest of the feed page's chrome and loading states. `ExploreSidebarNav` is the desktop rail: the For You / Following / Trending tab buttons and the Grid / List view buttons (both prop-driven, highlighted from `ExploreFeed`'s optimistic `tab`/`layout`), plus a "Saved" `<Link>` to `/wishlist` that shows its own `useLinkStatus` pending state — see "Tab and layout switches highlight optimistically" below. `Sidebar`'s "Creators to follow" rail is a fixed-size slice (`SUGGESTED_CREATORS_LIMIT`, `apps/api/src/modules/follows/follow.constants.ts`) of the ranked suggestion pool (see `apps/api/src/modules/follows/README.md`); its "Find more" button opens `SuggestedCreatorsModal`.
- `suggestions/components/SuggestedCreatorRow.tsx` — one suggested-creator row (avatar, name, follower count, Follow button), shared by the sidebar rail and `SuggestedCreatorsModal` so the two surfaces never drift in markup.
- `suggestions/components/SuggestedCreatorsModal.tsx` — the expanded, scrollable "Creators to follow" modal opened from the sidebar's "Find more" button. Infinite-scrolls the same ranked pool the rail's first page comes from, via `useInfiniteSuggestedCreators` + the shared `useLoadMoreOnVisible` sentinel (same pattern as `BrandsGrid`/`ExploreFeed`).
- `feed/api/exploreFeedApi.ts`, `exploreFeedSchemas.ts` — feed/comment/reply fetches and the `FeedPost`/`FeedComment`/`FeedCommentReply` shapes everything above is built on.
- `feed/api/exploreFeedQueryKey.ts` — `buildExploreFeedQueryKey`, the one place the feed's cache key is built, shared by `useInfiniteExploreFeed` and the server-rendered `app/explore/page.tsx` so the two always match. See "First feed page is server-rendered" below.
- `posts/hooks/usePostCardState.ts` — the mutation/state bundle (`gated`, like/save/follow mutations, `useLookComments`, and the drop and tag report windows) shared by `PostCard` and `PostDetailModal` so both stay in sync with the same query cache.
- `posts/components/PostReportMenu.tsx`, `ReportContentModal.tsx`, `ReportTagModal.tsx` and `posts/hooks/useReportContent.ts`, `useReportTag.ts` — reporting from a drop's options menu. **Report** sends the whole drop to `POST /content-reports`. **Report a tag** only appears when the drop has tags. It lets the viewer pick which tagged product, a reason and a note, and sends it to `POST /tag-reports`, which lands in the admin **Tag reports** queue. The feed only carries approved tags, which are the only ones the API accepts reports for, so every tag in the picker is reportable.
- `comments/hooks/useLookComments.ts` — the top-level comments query for one post, the `comments:<lookId>` socket room subscription (joined only while the comments panel is open), live-append handling for `comment:created`/`comment:reply:created`, and the optimistic `submitComment` — see "Real-time comments and replies" below.
- `comments/hooks/useCommentReplies.ts` — one comment thread's reply pagination (`useInfiniteCursorPage`) and the optimistic `submitReply`; instantiated per `CommentThread`, not shared across comments.
- `feed/hooks/useInfiniteExploreFeed.ts`, `useInfiniteSavedPosts.ts`, `useLikeLook.ts`, `useSaveLook.ts`, `useFollowCreator.ts`, `useTrendingTags.ts`, `useSuggestedCreators.ts`, `useInfiniteSuggestedCreators.ts`, `useExploreAuthGate.ts`, `useExploreFeedSocket.ts` — one hook per query/mutation/concern; `useExploreAuthGate`'s `gated()` redirects an unauthenticated visitor to sign-in instead of letting them like/save/comment/reply/follow. `useSuggestedCreators` (unpaginated, `SUGGESTED_CREATORS_LIMIT`-sized) backs the sidebar rail; `useInfiniteSuggestedCreators` (cursor-paginated) backs the "Find more" modal — both call `GET /follows/suggested-creators`, just with/without a `cursor`.
- `posts/hooks/useRecordLookView.ts` — fires `POST /creator-looks/:lookId/views` (gamification view-tracking, see `../../creator-looks/README.md`'s "View tracking" section on the API side) the first time a `PostCard` becomes at least half-visible in the viewport, then disconnects — a plain `IntersectionObserver`, same primitive `@/shared/hooks/useLoadMoreOnVisible.ts` uses for infinite scroll, but fire-once rather than fire-on-every-intersection.
- `feed/utils/feedCacheUpdate.ts` — `patchPostInFeedCaches` / `patchCreatorInFeedCaches`, applying an optimistic/server like/save/follow patch to a post across **every** React Query cache it might be sitting in: the explore feed (`["explore-feed"]`), the saved grid (`["saved-posts"]`), a creator profile's own look grid (`["creator-looks", handle]`), look search results (`["look-search"]`), and a single deep-linked look (`usePublicLook`'s `["creator-looks", "public", lookId]`). It walks the `FEED_POST_QUERY_ROOTS` list and shape-guards each entry (infinite `FeedPage` vs. a bare `FeedPost` vs. anything else, e.g. the co-located `["creator-looks", "detail", id]` editor cache which it leaves alone). `cancelFeedPostQueries` cancels those same roots in the mutations' `onMutate`. See "A like/save/follow has to reach the post in every cache" below.
- `comments/utils/commentCacheUpdate.ts` — the id-deduped cache operations `useLookComments`/`useCommentReplies` share: appending a new comment/reply exactly once regardless of whether it arrived via the submitter's own optimistic insert, the REST response, or the live socket echo; reverting an optimistic reply on failure.
- `utils/offlineActionTypes.ts` — the queue-action-type string each of like/save/follow enqueues and
  replays under, shared between the mutation hook and `offlineActionHandlers.ts` so the two can
  never drift apart.
- `utils/offlineQueueableToggle.ts` — `toggleWithOfflineQueue`, the one place that decides whether a
  like/save/follow runs for real now or gets queued for later — see "Liking, saving, and following
  work with no connection" below.
- `offlineActionHandlers.ts` — registers the real API call each queued like/save/follow replays
  through once the connection returns (`apps/web/src/features/pwa`'s generic queue processor calls
  these back by action type; see that module's README for the queue itself).
- `feed/utils/trendingRank.ts` — `buildTrendingRankByPostId`, the one place that turns a ranked-tab feed
  page into rank-1/2/3 badge assignments — see "Rank badges follow `isTrending`, not array position"
  below.
- `posts/utils/lookPermalink.ts` — `lookPermalinkPath`, the one place that knows a look's shareable URL is
  `/creator/:handle?look=:id` — shared with `notifications`' `resolveNotificationHref` so the two can
  never point at a different shape for the same thing.
- `socketEvents.ts` — the client-side mirror of the API's `SOCKET_EVENTS`/payload shapes this feature listens for (`look:created`, `feed:sync:*`, `comments:*`, `comment:created`, `comment:reply:created`).
- `feed/hooks/useExploreTabs.ts` — the tab list both tab bars render: For You / Following / Trending, plus **Builds** while the `outfit_public_feed` flag is on for the viewer (`useFeatureFlag`). On the Builds tab `ExploreFeed` shows `PublicBuildsFeed` from `../outfit-build` instead of the look feed, and doesn't fetch looks at all. `ReportContentModal` and `useReportContent` are reused there for reporting builds and build comments (`targetLabel="build"`, targets `OUTFIT_BUILD` / `OUTFIT_BUILD_COMMENT`).

## Funnel

**User-facing:** anyone can browse `/explore`, switch tabs, and scroll the feed. Clicking a post's photo opens `PostDetailModal` with the same content as the card, laid out beside the image instead of below it. Liking/saving/following/commenting all prompt a sign-in redirect if the visitor isn't authenticated (`useExploreAuthGate`). Signed-in creators post via the floating `AddPostButton`.

**Technical:** `ExploreFeed`/`SavedPostsGrid` fetch pages via `useInfiniteExploreFeed`/`useInfiniteSavedPosts` → `exploreFeedApi` → `GET /explore/feed` / `GET /explore/saved`. `PostCard` and `PostDetailModal` both read their interactive state from `usePostCardState`, so liking/saving/commenting from either place updates the same React Query cache entries (`patchPostInFeedCaches`) and stays consistent across the feed, the saved grid, a creator profile's grid, look search, and any open detail modal — see "A like/save/follow has to reach the post in every cache". `useExploreFeedSocket` keeps the "N new looks" banner live by asking the server for a tab-scoped count (`FEED_SYNC_REQUEST`/`FEED_SYNC_RESULT`, backed by `creatorLookService.countNewSince`) rather than counting anything itself.

## Real-time comments and replies

**User-facing:** opening a post's comments panel shows top-level comments with up to two replies inline per comment; "View N replies" expands the rest, paginated. Anyone with the panel open sees new comments and replies land live, from anyone — no refresh, no polling. Posting a comment or reply appears immediately (optimistic), before the server confirms it.

**Technical:** `useLookComments(lookId, isOpen)` fetches `GET /creator-looks/:lookId/comments` and, while `isOpen`, joins the `comments:<lookId>` Socket.IO room (`comments:subscribe`/`comments:unsubscribe`, mirroring `../leaderboard`'s per-category room lifecycle on the API side — see `creator-looks/README.md`'s "Real-time comment replies"). `comment:created`/`comment:reply:created` events append directly into the `["look-comments", lookId]` query cache (and, if a thread happens to be expanded, into that comment's `["look-comment-replies", lookId, commentId]` infinite-query cache too) via `commentCacheUpdate.ts` — never a refetch, since the event already carries the full new row. `CommentThread` owns each comment's own reply pagination independently via `useCommentReplies`, using the shared `useInfiniteCursorPage` (`@outfiqe/hooks`) against `GET /creator-looks/:lookId/comments/:commentId/replies`.

**Every append is id-deduped, because both self-echo and redelivery are expected, not edge cases.** The submitting user's own socket is a member of the room it just broadcast to, so their own comment/reply arrives twice: once from the optimistic insert → REST response, and again from the live event. Separately, the API's Redis Streams consumer group is at-least-once, so a crash-before-ack can redeliver the same event later. `appendCommentIfNew`/`applyReplyToCommentCaches` (`comments/utils/commentCacheUpdate.ts`) check the target cache for the id before inserting, so both cases are silent no-ops rather than a duplicate row in the UI.

**Optimistic replies revert precisely, not with a full refetch.** A failed `submitReply` calls `revertReplyOptimisticInsert`, which removes only the temp-id entry from both the parent comment's `previewReplies` and the expanded infinite-replies cache (and decrements `replyCount`, floored at zero) — chosen over invalidating the whole comments query so a failed reply doesn't also discard other live updates that landed in the meantime.

## A like/save/follow has to reach the post in every cache

`PostCard` and `PostDetailModal` render their like/save/follow state straight from the `post` prop —
they hold no local state — so the icon only flips when the query cache that `post` came from is
patched and a new object is handed down. `patchPostInFeedCaches` used to touch only `["explore-feed"]`
and `["saved-posts"]`. The same `PostDetailModal` is also opened from a creator profile
(`detailPost` derived from `["creator-looks", handle]`, or `usePublicLook`'s
`["creator-looks", "public", lookId]` for a look not in the grid) and from look search
(`["look-search", q]`). Liking a post there hit the API but never patched the cache the modal was
reading, so the flame never moved and every further click re-sent the same stale `liked` value —
"works in the feed, dead everywhere else". The fix is to patch **every** `FEED_POST_QUERY_ROOTS`
cache (shape-guarded), and `cancelFeedPostQueries` cancels the same set so an in-flight refetch
can't clobber the optimistic patch. `useFollowCreator` also gained an `onSuccess` that reconciles
`isFollowingCreator` to the server's `following` value, matching `useLikeLook`/`useSaveLook`.

## For You and Trending must wait for auth to resolve before their first fetch

**The bug this section explains:** For You and Trending sometimes rendered every post as
`isFollowingCreator: false` (and the equivalent for likes/saves) even for a creator the viewer
genuinely followed — but only on those two tabs, never on Following, and only sometimes, which made
it look like a caching problem for a long time. It wasn't a cache-propagation bug at all —
`patchCreatorInFeedCaches` and the persisted-cache revalidation both already covered this correctly
(see the section above). The actual cause was that `ExploreFeed` enabled the For You/Trending query
the instant the component mounted, without waiting to find out whether the viewer was even logged
in.

`AuthProvider` resolves the session asynchronously — it reads a `has_session` cookie, then calls
`/auth/session` and `/auth/me`, and only then calls `setAccessToken`, which is what makes the
`apiClient` request interceptor attach an `Authorization` header at all (`packages/client/src/client/index.ts`
— the interceptor reads a plain in-memory `accessToken` variable synchronously at request-send time,
nothing async). `ExploreFeed`'s `feedEnabled` used to be `!isFollowingTab || (isAuthResolved &&
isAuthenticated)` — true immediately for For You/Trending, false until resolved for Following. Since
React fires effects for a deeply-nested child before its ancestor's effect in the same commit, the
feed's fetch-on-mount effect runs before `AuthProvider`'s own effect has even started its async
session check, guaranteeing (not just risking) that the very first For You/Trending request for a
logged-in visitor goes out with no token — hitting `GET /creator-looks/feed`'s `optionalAuth`
middleware as a fully anonymous viewer. The backend has no bug here either: with no `viewerId` it
correctly returns `isFollowingCreator: false` for everyone, since it has no viewer to check follow
rows against. That wrong response then sits in the query cache with nothing to invalidate it once
auth actually resolves a moment later — `refetchOnMount` only re-fires when a _new_ observer
subscribes to a query key, and this one already had one from the premature first mount.

Following was never affected because it already gated `feedEnabled` on `isAuthResolved &&
isAuthenticated` — it has to, since "posts from creators you follow" can't be computed at all before
knowing who's asking. For You and Trending never got that same guard, because they're meant to work
for anonymous visitors too and nobody wanted to needlessly delay the public case. The actual fix
keeps that anonymous case fast: `feedEnabled` is now `isAuthResolved && (!isFollowingTab ||
isAuthenticated)`. A visitor with no `has_session` cookie at all resolves `isAuthResolved` to `true`
synchronously, in the same tick, with zero network round trip (`AuthContext.tsx` dispatches
`AUTH_LOGOUT` immediately when the cookie is absent) — so the public feed still loads with no added
delay. Only a visitor who might be logged in now waits the one real round trip needed to find out,
which is exactly the visitor for whom `isFollowingCreator` needs to be correct in the first place.
`ExploreFeed.authTiming.integration.test.tsx` renders `ExploreFeed` behind the real `AuthProvider`
with a deliberately delayed `/auth/session` response and asserts the first feed request carries the
resolved token — proven to fail without this fix and pass with it, not just asserted.

## Liking, saving, and following work with no connection

**User-facing:** tapping like, save, or follow shows the change immediately, whether or not there
is a connection. Offline, it is remembered and sent for real the moment the connection comes back —
nobody has to notice, retry, or do anything differently.

**Technical:** each of `useLikeLook`/`useSaveLook`/`useFollowCreator`'s `mutationFn` calls
`toggleWithOfflineQueue` instead of the real API function directly. Online, it's a pass-through.
Offline, it calls `enqueueOfflineAction` (`apps/web/src/features/pwa`) with the action's type and a
key built from the item's id — so liking the same look twice while offline collapses into one
queued action, not two — and resolves with `null` instead of a real server response, which
`onSuccess` treats as "nothing to reconcile yet" and leaves the optimistic `onMutate` patch exactly
as it was. `offlineActionHandlers.ts` registers the real API calls the queue replays these through
once back online; it is imported once, for its side effect, from `app/providers.tsx` — not from
inside the hooks themselves, because a hook's module only loads on a page that actually renders it,
and the queue needs every handler registered before the very first drain, regardless of which page
happened to load first this session.

## Sharing a look, a profile, or a product

**User-facing:** every look, creator profile, and product has a Share button. On a phone, it opens
the same share sheet as any other app — Messages, WhatsApp, whatever's installed. On a browser with
no share sheet, it copies the link instead and says so.

**Technical:** `usePostCardState`'s `shareLook` builds the payload — a title, the caption as the
share text (falling back to a generic line when there is none), and an absolute URL built from
`lookPermalinkPath` — and hands it to `apps/web/src/features/pwa`'s `shareOrCopyLink`, which is the
one function actually deciding share-sheet-or-clipboard; see that module's README for how. Creator
profiles and products build the same kind of payload inline in `CreatorProfile.tsx`/`ProductDetail.tsx`
rather than through a shared hook, since each only needs it in exactly one place — `shareLook` earns
its own function by being needed identically from both `PostCard` and `PostDetailModal`.

## Non-obvious rationale

**`PostTagPill` shows the creator's height alongside the size they tagged, reusing the "real fits, real sizes" convention `product-detail`'s `SeenOnCreators.tsx` already established on a product's own page**, rather than inventing a new way to convey fit. Both are formatted with the same `formatHeight` util. The pill only grows a second line when there's something to show — a tag with no size (predates the required-size rule) and a creator who hides their height (`FeedCreator.heightCm` is already `null` by the time it reaches the client — see the api's `creator-looks` README) both fall back gracefully, down to the original single-line, name-only pill.

**Grid layout is masonry, not CSS grid.** Every post used to render at one fixed `4/5` aspect, so `ExploreFeed`'s Grid layout used a plain `grid grid-cols-2 xl:grid-cols-3` — uniform-height tiles have no packing to do, and CSS `columns`' `column-fill: balance` was tried and rejected earlier for exactly the reasons `SavedPostsGrid`/`search` avoid it too (see their own history): it reads top-of-column-1 to bottom-of-column-1 first (wrong order for a relevance/recency-ranked feed) and can leave a tall empty gap in a short feed since `break-inside-avoid` tiles can only cut on tile boundaries. Once creators could choose a `PostLayout` (`PORTRAIT`/`SQUARE`/`TALL`, `apps/api/src/modules/creator-looks/README.md`) that plain grid rationale inverted — a real feed of mixed-height tiles in a fixed-row grid leaves ragged gaps exactly like the `columns` problem it was chosen to avoid. `ExploreFeed`'s Grid layout now reuses the same `react-masonry-css` + `EXPLORE_GRID_BREAKPOINT_COLUMNS` pattern `search` already had proven for these same `PostGridCard` tiles. The one wrinkle: the "Recent & popular" divider used to be one `<Fragment>` inside a single grid (a `col-span-full` row at a computed index) — masonry distributes children into separate column `<div>`s, so a divider can't sit "at position N" inside one `<Masonry>` and still span full width. `ExploreFeed` instead splits `posts` at `fallbackBoundaryIndex` into two slices, each its own `<Masonry>` block, with the divider paragraph rendered between them — same visual/functional result, no `col-span-full` needed.

**The server-rendered grid starts with the column count the device will end up with.** `react-masonry-css` can't see the screen on the server, so it renders its `default` (three columns), then switches to two after the page loads on anything narrower than 1280px. On a phone that re-sorted every visible tile at once (layout shift 0.31). `app/explore/page.tsx` now reads the browser's user agent (`feed/api/serverGridColumnCount.ts`, using Next's `userAgent`) and passes `initialGridColumnCount` down: two columns for phones and tablets, three for everything else (`pickInitialExploreGridColumnCount`). `ExploreFeed` gives the grid only that count until it has hydrated, then hands over to `EXPLORE_GRID_BREAKPOINT_COLUMNS`, which gives the same count on those devices, so nothing moves. A desktop window narrower than 1280px still reflows once, because its user agent says desktop.

**A work-account viewer (platform staff, tenant staff or rider) sees like/comment/follow/report treated differently, not uniformly hidden.** The backend rejects all four for an `ADMIN`, `TENANT_STAFF` or `RIDER` role, and lets `CUSTOMER` and `BRAND_OWNER` accounts engage (`assertCanEngage`, see `apps/api/src/modules/creator-looks/README.md`), but `usePostCardState` (the single source of `isWorkAccount`/`likeDisabledReason` for both `PostCard` and `PostDetailModal`) applies three distinct UI treatments rather than one: **like** and **stash** stay visible but disabled, each wrapped in a `Tooltip` explaining why — the same explanatory copy the backend 403 would otherwise show a confused admin as a bare toast — since liking is a low-stakes, easily-explained restriction where showing the reason costs nothing; **comment** and **follow/report** are hidden outright (`onCommentClick={undefined}` falls through to `PostActionsRow`'s existing read-only-count fallback; `PostCardHeader` drops its whole follow+report cluster via `!isAdmin`) rather than shown disabled, since a comment box or a follow button an admin can never use is just visual noise once the reason is already established by the like tooltip elsewhere on the same card. The "Creators to follow" sidebar rail goes further and hides itself as a whole widget for a work-account viewer, and the For you and Following tabs lock, since every row would otherwise be a dead end. Both read `isWorkAccount` (so riders are covered, not only staff) and, before sign-in resolves, the last viewer's work-account hint from `features/auth/utils/workAccountViewerHint.ts`.

**First feed page is server-rendered.** `ExploreFeed` is a client component (URL-driven tabs, infinite
scroll, socket, optimistic mutations), so the feed — including the LCP image — used to paint only
after the JS bundle downloaded, hydrated, and the feed query resolved. `app/explore/page.tsx` now
`prefetchInfiniteQuery`s page one of the default/`for_you` (or `trending`) tab on the server via
`feed/api/serverExploreFeed.ts` and hands it down through a `HydrationBoundary`, so the grid renders in
the initial HTML and the first few images carry `eager`. The server fetch is anonymous and cached
(`revalidateSeconds: 30`). `/creator-looks/feed` is `optionalAuth`, so the anonymous fetch
is a valid feed rather than an error. Reading `searchParams` makes the page dynamic (it is no longer
in the prerendered browse-shell set), but the 30s fetch cache keeps origin load flat.

The server and the browser must build the cache key the same way, so both use
`buildExploreFeedQueryKey` (`feed/api/exploreFeedQueryKey.ts`). That key ends with the viewer (`"anonymous"`
for a logged-out visitor) so one person's feed is never shown to another. When the viewer was added to
the browser's key, the page kept writing to the old two-part key. The server's data was never used,
and every visit loaded the feed twice. The page now writes to the anonymous key, and only when the
request has no `refresh_token` cookie (`hasServerSessionCookie`, `features/auth/api/serverAuth.ts`).
Someone who may be signed in gets their own feed from the browser instead. That way they never see a
logged-out feed first, then a skeleton, then their real feed.

**Tab and layout switches highlight optimistically, via `usePendingSelection`.** `tab`/`layout` live
in the URL (`?tab=`/`?layout=`), and `app/explore/page.tsx` reads `searchParams`, so a `router.replace`
to a new tab is a full RSC round-trip — the highlight (derived from `useSearchParams`) would otherwise
only move once that commits, ~half a second of dead click on a slow connection. `ExploreFeed` wraps
each of `committedTab`/`committedLayout` in `@/shared/hooks/usePendingSelection` (keyed on the
committed value), so `markPending(next)` immediately makes `next` the effective value everywhere —
the sidebar/tab-strip highlight, the feed query key, the socket sync, the auth gate — and it
reconciles the moment `useSearchParams` catches up (or after the hook's 3s stuck-timeout). This is
the same hook and pattern `features/shop/components/ShopResults.tsx` uses for its type filter. The
sidebar's "Saved" item is a real `<Link>` to `/wishlist`, not a same-page toggle, so it can't use
`usePendingSelection`; it takes the `<Link>`-native route: a `useLinkStatus()` child that highlights
the row and pulses a dot while the navigation is in flight, matching `ShopExploreToggle` and
`DashboardSidebarLink`.

**The feed's skeleton gate no longer waits on client auth.** It previously showed a skeleton until
`useAuth` resolved, which threw away the server-rendered feed on every load. It now renders whatever
posts are in cache immediately; the skeleton only shows for a genuinely empty, still-loading feed
(or the `following` tab before auth resolves). `following` stays client-only — its feed is
per-user and not worth server-rendering for a tab most first-time visitors never open.

**`PostDetailModal`, `AddPostButton`, `Sidebar` and the List-layout `PostCard` are `next/dynamic`
imports.** None of them is on the first-paint path for the default Grid feed — the modal only mounts
on a tile click, the FAB opens `creator-dashboard`'s heavy `PostModal`, the right rail is
client-only data, and `PostCard` only renders in the non-default List layout — so keeping them out
of the route's initial chunk is worth the extra request when they are actually needed.

**`AddPostButton` sits higher on mobile when the user is signed in.** Below `sm` the global
`FloatingChatLauncher` bubble (`messaging`, mounted in `app/providers.tsx`) sits just above the
`MobileTabBar` at `bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4`, so on `/explore`
and creator profiles this FAB stacks on top of it at
`bottom-[calc(9rem+env(safe-area-inset-bottom))]` (a 48px launcher plus an ~8px gap); signed-out
users, who never see the launcher, take the launcher's own slot. Both offsets add
`env(safe-area-inset-bottom)` so the pair clears the tab bar (which does the same) on a notched
phone. On mobile both buttons are `size-12` circles for a tidy cluster; at `sm` and up the
launcher moves to `bottom-6` and this FAB becomes the `Post` pill, so the stacking only matters
below `sm`.

**Like/save/follow all set `networkMode: "always"`, and that is what makes queueing them possible
at all — not an unrelated hardening.** React Query's default `networkMode: "online"` pauses a
mutation started while offline before ever calling `mutationFn` — so without this, `mutationFn`'s
own offline check inside `toggleWithOfflineQueue` would simply never run, and the mutation would
just sit paused instead of being queued. `"always"` hands control to the mutation function itself,
which is exactly where the decision needs to be made.

**`useSuggestedCreators` and `useInfiniteSuggestedCreators` use query keys `["suggested-creators"]`
and `["suggested-creators", "infinite"]` on purpose — not two unrelated names.** `useFollowCreator`
invalidates `["suggested-creators"]` on every follow/unfollow; React Query's default (non-`exact`)
invalidation matches by key _prefix_, so that one invalidation call refreshes both the sidebar rail
and, if open, the "Find more" modal's infinite list — a creator who was just followed disappears
from both without either hook needing to know the other exists.

**`useExploreFeedSocket` re-syncs on tab change, and never counts `look:created` pushes itself.** The server's `FEED_SYNC_REQUEST` handler computes a count that's genuinely scoped to the open tab (follow graph for Following, hashtag for a tag tab, trending pool for Trending/For You — see `creator-looks/README.md`), so it's re-emitted on every `tab` change, not just on socket `connect`, and the count is reset to `0` immediately on switch so it never shows a number left over from a different tab. The `look:created` broadcast is intentionally coarse — every connected client gets it regardless of what tab they're viewing, since the server doesn't know per-socket which posts are relevant to which viewer's Following/hashtag filter. So the client treats it only as a "something changed, go re-ask" signal (debounced via `LOOK_CREATED_RESYNC_DEBOUNCE_MS` so a burst of posts coalesces into one request) rather than incrementing a local counter — the server's tab-aware `countNewSince` stays the single source of truth for what's actually new to _this_ viewer on _this_ tab.

**The "N new looks" banner is deliberately disabled on For You/Trending (`isLiveSyncTab`).** Those two tabs are trend-scored, not chronological — a just-created look has zero engagement and won't enter the ranked pool until the next `explore-trending-scoring` job runs (every 30 min, see `creator-looks/README.md`). `look:created` fires the instant a post is created, so a live banner there would promise "click to view" on content the ranked query can't actually surface yet, making the button look broken. Following and hashtag tabs don't have this problem — they're plain `createdAt desc` queries, so a new post is visible the moment it exists — so only those tabs request/accept a live sync.

**Rank badges follow `isTrending`, not array position.** Trending and For You used to badge posts "#1/#2/#3" purely by where they landed in the feed array (`TRENDING_RANKS[index]`), for every post in the tab. Both tabs can legitimately contain posts that were never actually trend-scored — `for_you`'s discovery list is interleaved with recent posts from creators the viewer follows regardless of those posts' own score (`creator-looks/README.md`'s "Re-ranks the trending pool for discovery" section), and `trending` itself falls back to a plain recency/like-count sort when nothing has scored yet at all — so a brand-new, zero-engagement post could land at index 0 or 1 and get badged as genuinely trending. Every feed post now carries a real `isTrending` boolean from the API (`creator-looks/README.md`'s "`isTrending` on each feed post reflects real trend score" section), and `buildTrendingRankByPostId` (`feed/utils/trendingRank.ts`) numbers only the posts where that flag is true, in the order they appear, capped at the three `TRENDING_RANKS` slots — an interleaved or legacy-fallback post is never counted, so it never receives a badge it didn't earn.

**For You shows a standing "gets more personalized" hint, not a conditional one — and it's dismissible, permanently.** `scorePersonalized`'s follow/engagement/hashtag boosts (`creator-looks/README.md`) are a genuine no-op multiplier for a viewer with no signal yet, so For You and Trending can look identical to a new or logged-out viewer — a real question users asked, not a bug. Telling them apart correctly (does _this_ viewer have any real signal yet) needs data this component doesn't have client-side without a new fetch, so the hint runs off `tab === EXPLORE_TAB.FOR_YOU` alone rather than trying to detect "no signal yet" — it stays eligible to show even once personalization is genuinely active, which is an acceptable trade for not adding a fetch just to decide whether to show one line of copy. A user who already knows this shouldn't have to see it forever, so `FormBanner` (`@outfiqe/design-system`) takes an optional `onDismiss` and renders a close (`X`, `lucide-react`) button when it's passed; `ExploreFeed` wires it to `isForYouHintDismissed`/`rememberForYouHintDismissed` (`feed/utils/forYouHint.ts`), so the dismissal is remembered across reloads and tab switches, not just for the current mount.

**The hint's dismissal is a cookie, not browser storage, so the server knows it.** It used to be a `localStorage` flag, which only the browser can read, so the hint could only appear after the page had loaded in the browser. It then pushed the whole grid down by its own height: the largest layout shift on the phone explore page (0.57). `rememberForYouHintDismissed` now writes the `outfiqe-for-you-hint-dismissed` cookie, `app/explore/page.tsx` reads it on the server (`feed/api/serverForYouHint.ts`) and passes `isForYouHintDismissedByCookie` down, and `ExploreFeed` uses that value until it has hydrated. A new visitor gets the hint in the first paint, and someone who dismissed it never sees it flash in. Older dismissals in `localStorage` are still honoured, and `carryOverLegacyForYouHintDismissal` moves them into the cookie on the next visit. `ExploreFeed.forYouHint.integration.test.tsx` covers every state (shown with a dismiss control, hidden immediately on dismiss with the cookie written, never shown again on a later mount once dismissed, an older `localStorage` dismissal, and the server-rendered first paint with and without the cookie) via the same MSW-mocked-feed harness `ExploreFeed.authTiming.integration.test.tsx` already established — `ExploreFeed.tsx` itself still has no broader test file (heavy hook surface — auth gate, socket, infinite query, router — see the "no test yet for `useRecordLookView`" note below for the standing pattern of documenting rather than silently skipping), but this specific piece of behavior is now covered rather than exempted.

**`useRecordLookView` only wires into `PostCard`, not `PostGridCard`/`PostDetailModal`.** `PostCard` is what actually renders in the main scrollable feed (List layout) and the saved-posts grid — the two surfaces someone genuinely scrolls past dozens of posts in. `PostGridCard` (Grid layout) is a lighter tile that opens `PostDetailModal` on click; wiring view-tracking into the grid tile too would double-count the same visit once for scrolling past the tile and again for opening the modal, so only the one canonical "a person had this post in front of them" surface reports a view. The hook itself is fully general (`lookId` + an `enabled` flag) if a future surface genuinely needs it. It skips firing entirely for the viewer's own post (`!isOwnPost`, from the same `usePostCardState` flag `PostCardHeader` already uses) purely to avoid a wasted network call — the backend's `recordView` already excludes self-views authoritatively (see `creator-looks/README.md`), so this is a client-side optimization, not the actual guarantee.

**Follow-up: no test yet for `useRecordLookView`.** Neither this hook nor its sibling `useLoadMoreOnVisible` (`@/shared/hooks`) has a unit test — `IntersectionObserver` isn't implemented by jsdom, and no test in this codebase currently mocks it, so adding one here would be introducing a first-of-its-kind test harness rather than following an established pattern. Verified instead via a live end-to-end pass (real feed, real scroll, confirmed the request fires once per post and `CreatorLookView`/`viewCount` land correctly — see `creator-looks/README.md`'s "View tracking" section). Worth circling back to add a shared `IntersectionObserver` mock and cover both hooks together.

**Every Follow button in this feature is now `disabled` while its toggle is in flight, matching Like and Save.** `PostCardHeader`, and `SuggestedCreatorRow` (used by both `Sidebar`'s "Creators to follow" rail and `SuggestedCreatorsModal`'s "Find more" list) were all missing this guard — a rapid double-tap could fire two overlapping `follow`/`unfollow` mutations before React re-rendered with the first one's optimistic state, both still reading the same stale closure. The backend's `follow`/`unfollow` are genuinely idempotent (`follow.repository.ts` checks `findUnique` inside the transaction before writing, so a duplicate call returns the existing state rather than erroring or double-counting), so this was never a data-corruption risk — but it was a real, avoidable source of duplicate network calls and an inconsistency with the rest of each row. `PostCard`/`PostDetailModal` thread `followMutation.isPending` through as `isFollowToggling` the same way `isLiking`/`isSaving` already flow to `PostActionsRow`; `Sidebar`/`SuggestedCreatorsModal` thread it through as `isFollowPending` — `SuggestedCreatorRow` already accepted that prop, it just was never passed. Note this guard is shared across every row in a suggested-creators list at once (one `useFollowCreator()` mutation per list, not per row), so following one creator briefly disables the others too — an acceptable, pre-existing trade-off of that single-mutation-per-list design, not something newly introduced here.

**`PostDetailModal` intentionally does not reuse `PostCard` directly.** Both are built from the same sub-components (`PostCardHeader`, `PostCarousel`, `PostActionsRow`, `PostTagPill`, `PostCommentsSection`) and the same `usePostCardState`, but `PostCard` is a page-flow block (header on top, image, then content stacked below) while `PostDetailModal` is a two-pane focused view (fixed image pane beside a scrollable content pane, sized like `creator-dashboard`'s `PostModal`/`MediaFormShell`). The detail modal was reshaped this way specifically so the caption and like/comment/save row are visible immediately next to the image — the previous single-column, page-scrolling layout let a tall image push that content below the fold with no visual hint that there was more to scroll to.

**A failed feed request shows an error with "Try again", not the empty-feed line.** `ExploreFeed` used
to show "Nothing here yet — try a different tab." whenever it had no posts and wasn't loading, and that
included a request that had failed. A server error looked exactly like a feed with nothing in it. When
the first page fails and there are no posts to show, it now shows "Couldn't load the feed." with the
message from `getErrorMessage` and a `Try again` button that refetches. This is the same pattern the
creator dashboard sections use (`ProgressSection`, `ShareSection`). `ExploreFeed.errorState.integration.test.tsx`
covers both the error message and the retry.

**The Following tab has its own empty state.** When `following` returns no posts, `ExploreFeed` tells the viewer to follow creators from the "Creators to follow" rail instead of showing the generic "Nothing here yet" line, because the API no longer substitutes trending posts (see `creator-looks/README.md`).

**An admin on a locked tab is redirected to `?tab=trending`.** `ExploreFeed` already showed Trending in place of For You and Following for admin accounts, but left the URL alone, so the address bar and the tab disagreed. Once auth has resolved as admin, a `router.replace` rewrites the tab param and keeps the layout param.

## List view fits the screen

A list post should show its whole photo without scrolling, like Instagram. `LIST_FEED_COLUMN_CLASS_NAME` narrows the column on short screens so a 4:5 photo fits, and `LIST_POST_MEDIA_CLASS_NAME` caps the photo height for taller shapes. `10.5rem` in both is the site header plus the post header. Photos use `showsWholeImage`, so a photo that does not match its frame gets bars instead of being cropped.

`PostCard` is a normal import in `ExploreFeed`, not lazy-loaded. Posts arrive from the server already drawn, and when the card code loaded separately the page briefly swapped a finished post for a placeholder and back.

The comment button opens `PostDetailModal` in every card view. The modal sizes its photo pane from the post's shape and pins the chime box to the bottom of the panel.

## There is no loading.tsx here

Next.js prepares `loading.tsx` before it knows the URL's query, so it could never tell `layout=list` from grid, and a refresh in list view flashed the grid skeleton. `app/explore/page.tsx` reads `layout` itself and passes it to `ExploreFeedLoading` as its own `Suspense` fallback, around the part that waits for data.

## Every member can post, discovery is earned

`AddPostButton` opens the composer (`PostModal`) for any signed-in shopper account, not only approved muses. Brand owners, staff, riders and admins don't see it, and a signed-out visitor is sent to sign in. The composer, its category picker and the guidelines step live in `creator-dashboard/looks` and `policies`.

`PostDetailModal` shows the post's category. When the viewer is the author, it also shows a `DiscoveryStatusNote` if the API says the post is held (`HELD_NEW_ACCOUNT`, `HELD_REVIEW`) or suppressed. The feed only sends `discoveryStatus` to the author, so other viewers never see a note. `ReportContentModal` offers "Not fashion-related" for drops only.
