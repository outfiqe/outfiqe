# hero-slides

## Purpose

Lets the team manage the banner slides at the top of the web app's homepage.

## Structure

- `api/heroSlidesApi.ts` — list slides (`GET /hero-slides/admin`), create one, save changes, and publish or hide it (`PATCH /hero-slides/:id`).
- `api/heroSlidesSchemas.ts` — Zod schemas for a slide.
- `components/HeroSlidesPage.tsx` — the slide list. One editor is open at a time.
- `components/HeroSlideRow.tsx` — one slide in the list, with Edit and Publish.
- `components/HeroSlideEditor.tsx` — the form for a new or existing slide, made of:
  - `HeroSlidePhotoFields.tsx` — the photo, the focus spot, both previews and the optional phone photo.
  - `HeroSlideTextFields.tsx` — title, tag, description and button.
- `components/HeroFocusPicker.tsx` — click the photo, or use the arrow keys, to mark the spot that must stay visible.
- `components/HeroSlidePreview.tsx` — how the slide is cropped on a computer or a phone.
- `constants/heroSlides.ts` — the query key and the title colour choices.
- `schemas/heroSlideForm.schema.ts` — validation for the form.
- `utils/focusPoint.utils.ts`, `utils/heroSlideForm.utils.ts` — focus spot arithmetic, and mapping between a slide and the form.

Choosing products uses the shared `components/ProductSelector.tsx`.

## Funnel

**User-facing:** an admin opens "New slide" or "Edit", uploads one photo, clicks the face, checks the computer and phone previews, fills in the text and saves. Publishing it shows it on the homepage.

**Technical:** `routes/_authenticated.hero-slides.tsx` → `components/HeroSlidesPage.tsx` → `components/HeroSlideEditor.tsx` → `api/heroSlidesApi.ts` → `apiClient` → `/api/hero-slides` in `apps/api/src/modules/hero-slides`.

## Non-obvious rationale

- **The preview copies the web banner's proportions** (16:5 and 4:5), fade and title sizes from `apps/web/src/features/landing`. The crop itself and the title size rule come from `@outfiqe/utils` (`hero-slide`), so they cannot differ. When the banner's look changes there, change `HeroSlidePreview.tsx` too.
- **A new photo puts the spot back in the middle**, because the old spot belongs to the old photo.
