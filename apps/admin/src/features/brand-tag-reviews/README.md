# brand-tag-reviews

## Purpose

Lets brand team members approve or decline the product tags muses add to their looks, and remove a tag that is already live.

## Structure

- `api/`: schemas and client for `/tag-reviews` (list, pending count, approve, reject).
- `hooks/`: cursor-paginated queue per status, the pending count, and the approve and reject mutations.
- `constants/brandTagReviews.constants.ts`: tab labels, empty copy, rejection reasons and approval-source wording.
- `utils/brandTagReviews.utils.ts`: wording for a tag and the rules for a valid rejection.
- `components/`: `BrandTagReviewsPage` (tabs, list, load more), `BrandTagReviewCard`, `RejectBrandTagModal`.

## Funnel

User-facing flow: Brand > Tag reviews. The Waiting tab lists tags muses added to the brand's products. A member approves one, approves and trusts the muse (their later tags skip the queue), or declines it with a reason and an optional note. The Approved tab lets a member remove a live tag.

Technical flow: component -> hook -> `brandTagReviewsApi` -> API. Every call requires `tag_reviews:manage`. A member who is also the muse that tagged the product gets `BRAND_SELF_DEALING`, shown as "You can't handle your own order."

## Non-obvious rationale

- Setting the brand's tag policy (open, trusted only, review every tag) is not here. It stays with the brand owner.

## Follow-ups

None.
