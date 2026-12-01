# locations

## Purpose

Where a shopper, a brand or an applicant says a place is. Nepal's places form a tree (province, district, municipality, and optional staff-added areas inside a municipality) and only municipalities and areas can be chosen. This feature gives every form one control, `LocationPicker`, to choose such a place, replacing the old typed-city field.

## Structure

- `components/LocationPicker.tsx` — the form control. Takes `value: { locationId, label } | null` and `onChange(selection)`, forwards its `ref`, `name`, `onBlur`, `id` and ARIA props to the search input, so it works inside a react-hook-form `FormField`/`FormControl` (the label and the error message wire up like any other field). It shows a debounced search box with a results list, and a "Browse by province" button under it.
- `components/LocationBrowserModal.tsx` — the drill-down opened by that button: provinces, then districts, then municipalities, then areas, with a breadcrumb and a Back button. A municipality or area row selects it; a municipality that has areas also has an "Areas" button to look inside it.
- `api/locationApi.ts` — `search(query)`, `listChildren(parentId)` and `get(locationId)` over `/api/locations`.
- `schemas/locationSchemas.ts` — the shapes the API returns (`LocationView`, `LocationChild`), the picker's value (`LocationSelection`) and `buildRequiredLocationSchema(message)`, the zod object forms use for their `location` field so a missing place reads as the form's own message ("Choose your delivery place").
- `hooks/useLocationSearch.ts`, `useLocationChildren.ts`, `useResolveLocation.ts`, `useLocationBrowseTrail.ts` — the search query, the children query (cached for a while, the tree rarely changes), the one-off fetch of a chosen row's label, and the breadcrumb state of the drill-down.
- `constants/location.constants.ts` — debounce, minimum query length, result limit, cache time and every user-facing string.
- `index.ts` — what other features import: `LocationPicker`, `buildRequiredLocationSchema`, `LocationSelection`.

## Funnel

**User-facing:** the shopper (or brand) starts typing a place and picks it from the list, each result shown as the place's label ("Godawari, Lalitpur"). Under two letters the list says to type more or browse. If nothing matches it says so, and if the lookup fails it says that too. Anyone who does not know the spelling taps "Browse by province" and walks down province, district, municipality, and (where staff have added them) areas, then taps the place. Picking closes the list or the browser and fills the field.

**Technical:** `LocationPicker` → `useLocationSearch` → `locationApi.search` → `GET /api/locations/search?q=&limit=`. Browsing: `LocationBrowserModal` → `useLocationChildren` → `locationApi.listChildren` → `GET /api/locations?parentId=`; choosing a row calls `useResolveLocation` → `GET /api/locations/:id` for the label, then `onChange({ locationId, label })`. Forms keep the value as `location` and send only `locationId` to their API (`apps/api/src/modules/locations`).

## Non-obvious rationale

**The label comes from the server.** A label is not simply the place's name: a municipality named like its district shows once ("Kathmandu"), others show with their district ("Godawari, Lalitpur"). The API owns that rule, so the browser asks for the label of a place chosen by browsing instead of rebuilding it from the breadcrumb.

**Blurring puts the last chosen label back.** The search box is only a way to find a place, not a free-text field. Leaving it without choosing restores the chosen label, so the field never shows text that was not selected.

**Only selectable levels offer a select action.** Provinces and districts can only be opened. This mirrors the API, which refuses to save anything above a municipality.

**Older records have no `locationId`.** Saved addresses, pickup locations and bags from before places existed keep their `city` text but no id. Forms prefill the picker only when an id exists and otherwise ask the user to choose a place.
