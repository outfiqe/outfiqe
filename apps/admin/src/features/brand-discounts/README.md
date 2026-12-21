# brand-discounts

## Purpose

Lets brand members with `prices:manage` put products on sale, change a running sale, or end it.

## Structure

- `api/`: client for `POST`, `PATCH` and `DELETE /products/:id/discount`. The product list and the `activeDiscount` shape come from `brand-products`.
- `schemas/discountForm.schema.ts`: form rules, including the 70% ceiling the server enforces.
- `utils/discount.utils.ts`: maps the form to the request bodies, previews the sale price, and describes a running sale.
- `hooks/useDiscountMutations.ts`: save (edit, or start when none is running) and remove.
- `components/`: `BrandDiscountsPage` and `DiscountFormModal`.

## Funnel

User-facing flow: Brand > Discounts lists products with their sale, if any. A member starts a sale (percent or fixed amount, optional end date, live preview of the shopper price), edits it, or removes it after confirming. On a phone each product is a card with its actions at the bottom (`Table`'s `stackOnMobile`).

Technical flow: component -> hook -> `discountsApi` -> API -> product discount service. Every write requires `prices:manage`; the list is `GET /products/mine`, which requires `products:view`.

## Non-obvious rationale

- A role holding `prices:manage` without `products:view` can open the page but gets an explanation instead of a list, because the list endpoint refuses it.
- A sale starts at the moment it is saved. Editing never moves the start date.
- If the sale being edited or removed ended in the meantime, edit starts a fresh sale and remove counts as done.

## Follow-ups

- Sales that start in the future (the API takes a start date; the owner's screen does not offer one either).
