# Open Community & Muse Monetization: implementation plan

Source: the owner's "Open Community & Creator Monetization Program" proposal (Dec 2026).
Branch: `feat/open-community` (off `dev`). One chunk = one commit (or a few), reviewed before the next.

## Principle

Anyone can post. Discovery is earned per post. Monetization is earned per account, through review.

Three separate permissions that are one permission today (`requireApprovedCreator`):

| Permission        | Who                                                                          | Enforced by                                    |
| ----------------- | ---------------------------------------------------------------------------- | ---------------------------------------------- |
| **Publish**       | Any active `CUSTOMER` with a verified email who accepted the community rules | new `requireCanPublish` (shared guard)         |
| **Be discovered** | Per look: `CreatorLook.discoveryStatus = ELIGIBLE`                           | feed / trending / hashtag / suggestion queries |
| **Monetize**      | Approved muse (`isCreator && creatorStatus = APPROVED`), unchanged           | existing `requireApprovedCreator`, attribution |

## Product decisions (made for the owner; overridable)

1. **Names.** Keep "muse" for the verified creator (existing UI, terms, docs). Everyone else is a
   "member". The verified badge is the existing muse badge. `CreatorStatus` is unchanged; `APPROVED`
   still means verified muse.
2. **Who can post.** Active `CUSTOMER` accounts only, email verified, community rules accepted.
   Brand-owner posting stays a separate future feature (see one-account-one-role). Staff, riders and
   admins still cannot post.
3. **Members can tag products, subject to each brand's setting; only approved muses earn.** (Reverses
   the earlier "members cannot tag" decision.) Each brand chooses how tags from members who aren't
   muses are handled (`Brand.memberTagAccess`): `APPROVAL_REQUIRED` (default, every member tag waits
   for the brand and is never auto-approved), `SAME_AS_MUSES` (resolved by the brand's normal tag
   rule), or `MUSES_ONLY` (the tag is refused). Each tag records who made it (`taggedAs`
   `MEMBER` / `MUSE`, fixed at submission) so Brand Tag Review can filter members from muses.
   Commission attribution already requires an approved muse at order time, so a member's tag never
   earns; a member who is later approved earns only on sales placed after approval.
4. **Post categories.** Required on new looks, a fixed enum `LookCategory`: `OUTFIT` (daily outfit),
   `STYLING_IDEA`, `PRODUCT_FIND`, `REVIEW`, `TREND_TALK`. Existing looks are backfilled to `OUTFIT`.
5. **Discovery eligibility is per look, stored, not computed on read.** `LookDiscoveryStatus`:
   `ELIGIBLE`, `HELD_NEW_ACCOUNT`, `HELD_REVIEW`, `SUPPRESSED`.
   - Muse posts: `ELIGIBLE` at creation.
   - Member posts: `ELIGIBLE` if the author's account is at least 7 days old and has no active
     restriction; otherwise `HELD_NEW_ACCOUNT`. A daily job promotes held looks once the author
     qualifies (bounded batches, indexed).
   - Duplicate-image hit or the report threshold: `HELD_REVIEW` until staff decide.
   - Staff can set `SUPPRESSED` (stays on the author's profile, never in discovery) or `ELIGIBLE`.
   - Where it applies: For You, Trending, hashtag tabs, new-post counts, featured looks and follow
     suggestions require `ELIGIBLE`. The Following tab and the author's own profile show every
     non-removed look. Existing looks are backfilled to `ELIGIBLE`.
   - Muse posts are no longer the only discoverable posts: today For You/Trending filter on
     `creatorStatus = APPROVED`; that filter is replaced by `discoveryStatus = ELIGIBLE`.
6. **Posting quota (DB-counted, not IP).** Accounts younger than 7 days: 3 looks per rolling 24h.
   Older members: 10 per 24h. Muses: 20 per 24h. Named constants, overridable later via platform
   settings. Plus the usual per-IP rate limit on the route.
7. **Duplicate images.** A 64-bit dHash per uploaded look image, computed with `sharp` (already a
   dependency), stored on `ImageAsset`. On look create, Hamming distance ≤ 6 against another
   account's image from the last 180 days → the look is `HELD_REVIEW` and a system content report is
   opened. The same account reusing its own image is allowed.
8. **Reports.** Reuse `content-reports`. Add reason `NOT_FASHION`. 3 distinct open reports on a look
   → `HELD_REVIEW` automatically (not removed). Staff resolution sets it back to `ELIGIBLE` or
   `SUPPRESSED`/removes it.
9. **Repeat offenders.** Reuse `moderation-records` (upheld outcomes) and `platform-suspensions`.
   3 upheld content violations in 90 days → posting restricted for 14 days (a new posting-only
   restriction, not a full suspension). Restricted accounts cannot publish and new looks never
   become eligible.
10. **Public member profiles.** `/creator/:handle` serves any active `CUSTOMER` with a handle, not
    only muses. Muses keep the badge, shop tabs and earnings surfaces. Member profiles are
    `noindex` (thin-content and SEO-spam risk); muse profiles stay indexable.
11. **Community rules acceptance.** A public `/community-guidelines` page with a version. New
    accounts accept the Terms of Use and the Community Guidelines together with one signup checkbox
    (when a guidelines version is published, every account-creation path must record it). Existing
    members accept at their first post through the guidelines gate (stored version + timestamp, same
    pattern as the existing agreements); someone who accepted at signup is never asked again. A new
    version re-prompts.
12. **Eligibility to apply (Phase 2).** All of:
    - 500 followers **or** 10,000 qualified views in the last 30 days;
    - account at least 30 days old;
    - looks posted in at least 4 distinct weeks out of the last 8;
    - no active restriction and no upheld violation in the last 90 days.
      A **qualified view** is a distinct signed-in viewer per look, not the author, from an active
      account (`CreatorLookView` with `viewerId`). Thresholds live in platform settings with these
      defaults. Meeting them unlocks the application; it never grants anything.
13. **Application.** One step, on the platform only. A member who meets the thresholds (or whom
    staff invited) taps "Apply to become a muse" on the path-to-muse page, accepts the muse terms in
    a short confirm and may add an optional note. There are no social-profile, outfit-photo or
    long-form answers: staff review the applicant's Outfiqe profile, not Instagram. Submission
    requires eligibility or an invite (server-checked); an eligibility snapshot (followers,
    qualified views, weekly activity, account age, reports, violations, duplicate flags) is frozen
    on the application for the reviewer. The old `SOCIAL_PROFILE` and `OUTFIT_PHOTOS` methods and
    their columns stay in the database for historical applications (no migration) but no new
    submission or edit can use them. Staff can **invite** a user to apply, bypassing the numbers
    (creator outreach). Staff can reject even when the numbers are met.
14. **Existing muses are grandfathered.** No re-review.
15. **Monetization (Phase 3)** mostly exists: tagging, tag review, attribution (already requires an
    approved muse), commissions, earnings, withdrawals. Phase 3 adds the "Your path to muse"
    progress view, the "you can now apply" notification, and the public "Earn While You Dress"
    campaign page.
16. **Phase 4** (brand collaborations, expanded analytics, campaigns) is out of scope for this
    branch; outfit offers and creator competitions already cover part of it.

## Chunks

### Phase 1: open community

- **C1 API schema.** Enums `LookCategory`, `LookDiscoveryStatus`; `CreatorLook.category`,
  `discoveryStatus`, `discoveryHeldAt`; index for discovery queries; `ImageAsset.perceptualHash`;
  user community-rules acceptance fields; posting-restriction fields; `ContentReportReason.NOT_FASHION`.
  Migration with backfill (existing looks `OUTFIT` + `ELIGIBLE`). Shared types in `packages/types`.
- **C2 API publish path.** `requireCanPublish` guard; `create` uses it; members' tagged products
  allowed under each brand's setting; category required; DB posting quota; discovery status resolved at create; community
  rules accept endpoint; public profile for members; READMEs + tests. (Members tagging products
  was added later, see decision 3.)
- **C3 API discovery.** Swap the `creatorStatus = APPROVED` discovery filters for
  `discoveryStatus = ELIGIBLE`; daily promotion job; staff endpoint to set a look's discovery status.
- **C4 API trust & safety.** dHash on upload processing, duplicate check on create, `NOT_FASHION`,
  report-threshold hold, repeat-offender posting restriction.
- **C5 Web.** Composer for every member (category picker; tag picker for everyone, with a note that earning is for muses), guidelines
  page + acceptance step, member profile, explanatory copy for held posts on the author's own view.
- **C6 Admin.** Discovery status on the look moderation surfaces, duplicate-image flags, posting
  restriction visibility.

### Phase 2: eligibility and application

- **C7** Merge `feat/muse-application-form` into this branch and reconcile with current `dev`.
- **C8 API** eligibility service + platform settings + snapshot on submit + staff invite-to-apply.
- **C9 Web/Admin** "Your path to muse" progress, apply gating, snapshot in the admin review page.

### Phase 3: monetization launch

- **C10** "You can now apply" notification (event when eligibility flips), public
  "Earn While You Dress" page, docs/README sync.

## Release notes

Every phase contains migrations: a loud database-migration warning goes in each PR. The public docs
repo (muse/shopper pages) needs updating at Phase 3; pushing it needs the owner's OK.

## Release checklist

Before the release that contains this program:

1. **Publish the `COMMUNITY_GUIDELINES` policy document version in admin.** Until a version is
   published the guidelines gate is inert and members post without accepting anything.
2. **Regenerate `apps/api/openapi/openapi.json`** with `pnpm --filter @outfiqe/api docs:openapi`
   (needs Docker) and commit it; CI fails without it.
3. **Review the default eligibility thresholds** in platform settings (`muse.eligibility.*`:
   followers, qualified views and window, account age, active weeks and window, clean-record days).
   The "you can now apply" notice and the apply gate both read them live.
4. **Legacy applicants:** the muse application migration resets legacy one-click `PENDING` creator
   applicants to `NONE`; they must apply again through the form.
5. **Index build:** `creator_look_views(creator_look_id, created_at)` is created without
   `CONCURRENTLY`, so it blocks writes to that table while it builds. Run the migration in a quiet
   window and check the table size on a copy of production first.
6. **Public docs:** the shopper and muse pages in the public docs repo (`outfiqe-docs`) need updating
   for open posting, eligibility and the application form. Pushing it needs the owner's OK.

Migrations added on this branch (`ls apps/api/prisma/migrations | grep 202612191`):

- `20261219120000_open_community_posting`: post categories, look discovery status and holding,
  user posting restriction, a new report reason, image perceptual hash and supporting indexes.
- `20261219130000_search_by_discovery_status`: look search function only returns discoverable looks.
- `20261219140000_content_report_source`: marks whether a report came from a user or the duplicate
  image check.
- `20261219150000_add_muse_applications`: muse application, photo, event and note tables.
- `20261219150100_muse_application_notifications`: notification type for "more information needed".
- `20261219160000_muse_application_enum_values`: `ON_PLATFORM` application method and the invite
  notification type.
- `20261219160100_muse_eligibility`: eligibility snapshot on applications, invites table with its
  one-active-invite unique index, and the views index above.
- `20261219170000_muse_eligibility_notice_enum`: notification type for "you can now apply".
- `20261219170100_muse_eligibility_notice`: nullable `users.muse_eligibility_notified_at`, set once
  when the "you can now apply" notice is sent (no backfill, so every currently eligible member is
  notified on the first run after release).
