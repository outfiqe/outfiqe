# brand-outfit-offers

## Purpose

Shows the offers a brand sent to muses to drop its outfit builds as looks, and lets team members cancel an offer the muse hasn't answered.

## Structure

- `api/`: schemas and client for `GET /outfit-offers/sent` and `POST /outfit-offers/:id/cancel`.
- `hooks/`: cursor-paginated list and the cancel mutation.
- `constants/brandOutfitOffers.constants.ts`: refund wording. Status wording and tones are
  `OUTFIT_OFFER_STATUS_DESCRIPTION` in `@outfiqe/components`, shared with the staff offers list.
- `constants/outfitOffersFeature.constants.ts`: the feature switch this page follows.
- `utils/brandOutfitOffers.utils.ts`: when an offer can be cancelled, its deadline and refund lines.
- `components/`: `BrandOutfitOffersPage` (list, load more, cancel confirmation) and `BrandOutfitOfferCard`.

## Funnel

User-facing flow: Brand > Outfit offers lists every offer with its amount, status, next deadline and refund state. A member cancels an offer that is still waiting for the muse's answer after confirming; the money is refunded.

Technical flow: component -> hook -> `brandOutfitOffersApi` -> API. Listing and cancelling both require `outfit_offers:manage`. A member who is also the offered muse gets `BRAND_SELF_DEALING`.

## Non-obvious rationale

- Offers are part of Outfit Build, so the `outfit_builder` switch controls them. While it is off the API answers 404, the sidebar hides the page, and opening its address says offers aren't available yet.
- Sending an offer and finishing a pending payment redirect to the payment gateway, which returns to the Outfiqe app, so both stay with the brand owner. An unpaid offer says so.

## Follow-ups

None.
