# locations

## Purpose

Where a shopper, a brand or an applicant says a place is. Nepal's places form a tree (province, district, municipality, and optional staff-added areas inside a municipality), but the shopper-facing choice is two steps: a province, then a city (a municipality). Wards and neighbourhoods are typed by the user in the free-text address line next to the picker. This feature gives every form one control, `LocationPicker`, and staff can switch delivery off for a whole province or single cities; those stay visible but greyed out.

## Structure

- `components/LocationPicker.tsx` - the form control. Takes `value: { locationId, label } | null` and `onChange(selection | null)`, forwards its `ref` to the province select and its `id`, `name`, `onBlur` and ARIA props to the city input, so it works inside a react-hook-form `FormField`/`FormControl` (the picker renders its own "Province" and "City" labels, so callers do not add a `FormLabel`). It lays the two controls side by side and stacks them on phones, and shows the "We don't deliver anywhere in X yet." note.
- `components/ProvinceSelect.tsx` - the design-system `Select` of provinces; an undeliverable province is a disabled option labelled "(we don't deliver here yet)".
- `components/CityAutocomplete.tsx` - the design-system `Autocomplete` over the chosen province's cities, filtered client-side; undeliverable cities are disabled rows reading "We don't deliver here yet".
- `hooks/useLocationPicker.ts` - all the picker's state and rules: which province is shown, which cities, what the city box displays, and what choosing a province or city does.
- `hooks/useLocationChildren.ts` (provinces), `useLocationCities.ts` (cities of a province), `useLocationView.ts` (one place, used to find the province of an existing value) - React Query reads with a one-hour `staleTime`, since the tree is near-static.
- `utils/locationPicker.utils.ts` - pure helpers: `findProvinceId`, `resolveProvinceId`, `toCityRows` (filter plus the "show the district" flag).
- `api/locationApi.ts` - `listChildren(parentId)`, `listCities(provinceId)` and `get(locationId)` over `/api/locations`.
- `schemas/locationSchemas.ts` - the shapes the API returns, the picker's value (`LocationSelection`) and `buildRequiredLocationSchema(message)`, the zod object forms use for their `location` field so a missing place reads as the form's own message ("Choose your delivery place").
- `constants/location.constants.ts` - cache time, query keys and every user-facing string.
- `index.ts` - what other features import: `LocationPicker`, `buildRequiredLocationSchema`, `LocationSelection`.

## Funnel

**User-facing:** the shopper picks a province, then a city from that province's list (typing narrows it). Cities that share a short name show their district faintly ("Godawari" Lalitpur / Kailali). A province or city we do not deliver to is still listed but disabled with "We don't deliver here yet"; if the current province is switched off, a note says nothing is delivered there. Ward and area go in the address line ("Baseni, Ward 5"). Switching province clears the chosen city.

**Technical:** `LocationPicker` -> `useLocationPicker` -> `useLocationChildren` -> `GET /api/locations` (provinces with `isDeliverable`), `useLocationCities` -> `GET /api/locations/cities?provinceId=`, and for a prefilled value `useLocationView` -> `GET /api/locations/:id` to read its province from the path. Choosing a city calls `onChange({ locationId, label })`. Forms keep the value as `location` and send only `locationId` to their API (`apps/api/src/modules/locations`), which refuses a place with delivery off (`422 LOCATION_NOT_DELIVERABLE`); each form shows that server message through its existing error banner or toast.

## Non-obvious rationale

- **Brand forms don't grey out places.** The delivery switch only decides where shoppers can receive orders, so the brand pickup location and brand application forms pass `limitsToDeliverablePlaces={false}`; the API matches this with `findSelectableLocation`.

**The label comes from the server.** A label is not simply the place's name: a municipality named like its district shows once ("Kathmandu"), others show with their district ("Godawari, Lalitpur"). The API owns that rule and returns `label` in the cities list.

**The province is derived, not stored.** The picker holds only the shopper's last province choice, remembered together with the value it was made for. A choice stays in force while that value is current (or the value was cleared); when the value changes from outside, the province is read from the value's own path. This avoids an effect that copies props into state.

**Switching province clears the value.** Otherwise the form would keep submitting the old city under a different province. The picker calls `onChange(null)`; forms treat null as "no place chosen", and the cart field ignores it because its place always comes from the server.

**The city box is not free text.** Leaving it without choosing restores the chosen label, so the field never shows text that was not selected.

**Older records have no `locationId`.** Saved addresses, pickup locations and bags from before places existed keep their `city` text but no id. Forms prefill the picker only when an id exists and otherwise ask the user to choose a place. A saved area-level place (staff-added) is shown with its province preselected and its label in the city box, though it is not in the city list.
