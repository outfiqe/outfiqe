# Brands

## Purpose

Public reads for brand profiles — the browse-brands list, a single brand's public profile, and its approved products — plus a brand owner's self-service view/edit of their own profile. Brand _creation_ itself lives in `brand-applications` (an application gets reviewed and approved into a `Brand` row); this module only reads and lightly edits brands that already exist.

## Structure

- `brand.errors.ts` — `brandErrors`, the errors this module raises from more than one place (including `permissionDenied`, shared with `brand-guard.utils.ts`).
- `brand.routes.ts` — `GET /` (public list, optional auth), `GET /me` / `PATCH /me` (brand owner only, enforced on the membership role too), `GET`/`POST /me/workspace` (brand owner only), `GET /:id` (public profile), `GET /:id/products` (public).
- `brand.controller.ts` — thin request/response glue.
- `brand-workspace.service.ts` — `getMyWorkspace` / `createMyWorkspace`, the brand's CRM workspace (see Brand workspace below).
- `brand.service.ts` — `listPublic` (paginated browse), `getPublicProfile`, `getMyBrand`/`updateMyBrand`.
- `brand.repository.ts` — Prisma queries; `listPublic`/`countAll` support an optional case-insensitive `q` name filter, `findManyByIds` is the same filter applied to a known id set.
- `brand.utils.ts` — `toPublicBrandProfile`, the one mapper from a full `Brand` row (+ derived product/follow/contact-user info) to the public-safe shape (id/name/avatarUrl/bannerUrl/madeInNepal/rating/productCount/followerCount/isFollowing/contactUserId) — never the row's contact email/phone/instagram.
- `brand.types.ts` / `brand.schemas.ts` — types and Zod validation for the above.

## Funnel

**User-facing:** `/brands` browses all brands (cards, follow status if signed in); `/brand/:id` shows one brand's public profile and product grid.

**Technical:** `GET /api/brands?q=...` → `brandService.listPublic` → `brandRepository.listPublic`/`countAll` (both accept the same optional `q`) → `toPublicBrandProfile` per row. `GET /api/brands/:id` → `brandService.getPublicProfile` → `brandRepository.findById` + product/follow counts → `toPublicBrandProfile`.

## Non-obvious rationale

**`contactUserId` on the public profile (only, not the list) is the brand's `BrandMembership{role:
OWNER}` user id** (`brandRepository.findOwnerUserId`), added for `apps/web`'s "Message" button on a
brand's profile page (`apps/web/src/features/messaging/README.md`) — chat participants are always
`User`s, and a brand can have multiple staff, so this resolves who actually receives the message.
It's `null` if no owner membership exists yet, and it's only fetched for the single-profile
endpoint (`getPublicProfile`), not `listPublic`, to avoid an extra query per row on the browse grid
where nothing needs it.

**`Brand.tagReviewPolicy`, `Brand.autoApproveVerifiedBuyers` and `Brand.memberTagAccess` (how a member who is not a muse can tag: `APPROVAL_REQUIRED` default or `SAME_AS_MUSES`; a member's tag is never refused) are set through `PATCH /brands/me`** (both optional in `updateBrandProfileSchema`, flowing straight through `brandRepository.update`). They're read by `../creator-looks` when it resolves a new tag's review status, and by `../tag-reviews`. A policy change is **not retroactive** — it only affects tags submitted afterward; existing pending tags stay pending. Every brand was defaulted to `TRUSTED_ONLY` / verified-buyer auto-approve on / member tags need approval. All three are in the brand activity log's tracked profile fields. See `../creator-looks/README.md` "Brand tag review" and `../tag-reviews/README.md`.

**`GET /:id/products` now takes `optionalAuth` and threads the viewer through to `productService.listPublicByBrand`**, so a signed-in shopper sees real `isSaved` on a brand's product listing instead of it always reading `false` — see `../products/README.md`'s `isSaved` section for the batched, N+1-safe way that's computed.

**`q` on the public list endpoint doubles as the admin gamification sponsor-brand picker's search** (`apps/admin/src/features/gamification/BadgesSection/BrandSponsorField.tsx`, `apps/api/src/modules/badges`) rather than a second, admin-only "search brands" endpoint. The picker only ever needs a small set of public-safe fields (id/name/avatarUrl) to let an admin attach a sponsor to a badge, and this endpoint already returns exactly that, already paginated, already tested — a parallel lite endpoint would just be the same query with less code reuse. `countAll` takes the same `q` so a future caller that reads `.total` against a filtered list gets a consistent number, even though today's only consumers (the browse page, the sponsor picker) don't read it.

## Brand permissions

Every brand dashboard action names the permission it needs. The guards live in `apps/api/src/shared/utils/brand-guard.utils.ts` and the permission keys in `#constants/enums/brand-permission.enum.ts` (`BrandPermission`).

- `requireBrandAccess(actor, permission)` resolves the actor's brand and returns its id. The actor is the `BrandActor` the controller builds with `buildBrandActor`, never a bare user id, so the guard knows where the request came from. Two paths:
  - **Main site** (no `actor.workspace`): the brand comes from `brand_memberships`. No membership is `404 BRAND_NOT_FOUND`, a brand that isn't `ACTIVE` is `403 BRAND_SUSPENDED`, a missing permission is `403 BRAND_PERMISSION_DENIED`. Only the brand owner passes; staff rows still hold nothing, and shoppers who work for a brand have no `brand_memberships` row at all.
  - **Brand workspace** (`actor.workspace` set, only by `resolveBrandWorkspace` in `../crm-access` on a brand tenant host): the brand is the workspace's `linkedBrandId`, re-read from the database on every call, never taken from the request. The membership must still be `ACTIVE` in that organization, the brand must be `ACTIVE`, and the membership's role must hold the permission key. The brand's owner (`brand_memberships` OWNER) holds every permission. Someone with no membership in that workspace is refused without an entry; a removed member is refused and logged against the permission they tried.
- `requireBrandOwnership(actor)` is the same lookup but only the brand's owner passes, on both paths. Use it for actions that must never be delegated.
- `requireBrandMembership(actor)` returns the brand for any active member and checks no permission. It backs `GET /brands/me` on the workspace path.
- `refuseSelfDealing(actor, brandId)` records a denied entry (`self_dealing`) and raises `403 BRAND_SELF_DEALING`. Call it wherever a person would act on their own order, tag or offer through the brand.
- `requireBrandId` no longer exists, so a new brand-scoped action can't skip the decision.

Every refusal of a staff member by these guards is written to the brand activity log as a denied entry, and the catalogue writes are recorded in the same transaction as the change. See `../brand-activity/README.md`.

Owner-only forever: bank accounts (all), withdrawals (eligibility, create, list), brand identity edits (`PATCH /brands/me`), business verification documents and seller agreements (own guards in `../brand-compliance` and `../policies`), and closing the account (`../account-privacy`).

| Permission                | Covers                                                                                    |
| ------------------------- | ----------------------------------------------------------------------------------------- |
| `overview:view`           | dashboard overview, reliability stats                                                     |
| `products:view`           | product list, size standards list                                                         |
| `products:create`         | create a product, including its starting price and opening stock                          |
| `products:edit`           | update, delete products, size charts, size standards writes                               |
| `prices:manage`           | discount set/update/remove; a product update that changes `price` also needs it           |
| `stock:manage`            | stock adjustments                                                                         |
| `orders:view`             | fulfilment groups (list/detail), unavailable-item lists, pickup locations list            |
| `orders:handle`           | advance fulfilment, request cancellation, mark ready for pickup, report unavailable items |
| `returns:handle`          | list and confirm brand returns                                                            |
| `pickup_locations:manage` | create, update, set default, remove pickup locations                                      |
| `tag_reviews:manage`      | tag review queue, pending count, approve, reject                                          |
| `outfit_offers:manage`    | send, list, respond to build offers as the brand                                          |
| `earnings:view`           | brand build earnings, payout summary and ledger                                           |
| `activity_log:view`       | the brand activity log (`GET /brands/me/activity`)                                        |

## Brand workspace

A brand owner sets up the brand's CRM workspace (an `Organization` with `linkedBrandId` = the brand) themselves, before inviting anyone. Both routes are owner-only through `requireBrandOwnership` (staff are refused and logged; a suspended brand gets `BRAND_SUSPENDED`).

- `POST /brands/me/workspace` (`brand-workspace.service.ts`, rate limited per user) creates the workspace named after the brand, with a subdomain from `crmOrganizationService.generateUniqueSubdomain` (reserved names skipped, a numeric suffix on a clash), the owner as the creating membership with the built-in Admin role, and `WORKSPACE_CREATED` written to the brand activity log in the same transaction. It does not start the 60-day trial (`startsTrial: false`); the owner opts in through `crm-billing`. A second call returns `409 BRAND_WORKSPACE_EXISTS`; the unique index on `linked_brand_id` is the guard, so two simultaneous calls create one workspace and one gets the 409. If the subdomain is taken by a request that raced the check, the call returns `409 BRAND_WORKSPACE_SUBDOMAIN_TAKEN` and a retry picks a fresh one.
- `GET /brands/me/workspace` returns `null` before setup, otherwise `{ id, name, subdomain, seats: { used, limit }, advancedFeaturesEnabled }`. Seats in use are active members plus pending invites; the free tier is the owner plus one staff seat (`limit: 2`).

Staff are not stored here: a brand's staff are the active members of its workspace (see `../crm-access/README.md`, "Brand workspaces"). They keep their normal shopper account and can work for several brands, `brand_memberships` stays owner-only, and only the owner can invite staff, manage roles or remove people. The workspace comes with the ready-made roles Manager, Order handler, Catalogue editor and Viewer.

## Brand activity log

`GET /brands/me` returns the full brand record to the owner on the main site. Inside a workspace (any member, the owner included) it returns only `id`, `name`, `contactName`, `avatarUrl` and `bannerUrl`, never contact details, suspension details or anything private. `PATCH /brands/me` is owner-only through `requireBrandOwnership`, so a staff attempt is refused and logged as a denied entry. The update records the changed profile fields (`BRAND_PROFILE_UPDATED`: contact name, phone, Instagram, avatar and banner URL, tag review policy, auto-approve setting) in the brand activity log (see `../brand-activity/README.md`) in the same transaction as the write, and nothing when the body changes nothing. The email and suspension fields are never recorded.

## Brand staff and their own brand

Staff keep a normal shopper account, but they can't buy or swap in items of a brand whose workspace they are an active member of. `brandRepository.listBrandIdsUserWorksFor` and `listBrandIdsUserWorksForAmongProducts` answer "which of these brands does this user work for" in one query (active membership of the organization linked to the brand). The guards built on them live in `#lib/own-brand-work.utils.js` and raise `STAFF_OWN_BRAND_PURCHASE` / `STAFF_OWN_BRAND_SWAP`. A brand owner account never reaches them: `BRAND_OWNER` accounts are already refused by `requireShopper`.
