# locations (apps/admin)

## Purpose

Staff tooling for the Nepal location tree (province, district, municipality, area): a page to browse it and manage the
areas staff add, and a reusable `LocationTreePicker` that other editors (delivery-zone pricing now, coverage later) use to
choose places. Backs `/api/locations` in `apps/api/src/modules/locations`.

## Structure

- `api/locationsSchemas.ts` — Zod mirrors of the location responses and the `SelectedLocation` (`{ id, label }`) shape.
- `api/locationsApi.ts` — `listChildren` (public, active only), `listManagedChildren` (staff, includes inactive), `search`, `searchManaged` (staff, includes inactive, optional province), `createArea`, `updateLocation` (rename, (de)activate or switch delivery; thin `apiClient` calls + `.parse`).
- `constants/` — query keys, debounce and search limits, level labels, and the user-facing messages.
- `hooks/useLocationChildren.ts`, `hooks/useLocationSearch.ts` — the two read queries (one cache entry per parent).
- `hooks/useManagedLocationSearch.ts` — the staff search query; `hooks/useRevealLocation.ts` loads the trail to a chosen
  place's parent (reusing the cached browse listings) and `hooks/useHighlightedPlace.ts` times the row highlight.
- `hooks/useAreaMutations.ts` — add, rename and (de)activate an area, each toasting the server's message on failure.
- `hooks/useLocationDeliveryMutation.ts` — switch delivery on or off for a place, toasting the result or the server's error.
- `schemas/areaName.schema.ts` — validation for the add/rename name field.
- `utils/locationLevels.utils.ts` — which levels can hold areas and which are staff-added.
- `utils/locationDelivery.utils.ts` — which levels have a delivery switch, the nearest switched-off ancestor, and the state label.
- `utils/locationSearch.utils.ts` — where a search result sits (district, province) and the province of the current trail.
- `utils/locationTree.utils.ts` — pure selection helpers and `buildLocationLabel` (mirrors the API's "Municipality, District" label).
- `components/LocationsPage.tsx` — the browse page (route `/delivery-zones/locations`).
  `LocationManageSearch` (the search box and its results), `LocationBreadcrumb`, `LocationRow`, `LocationDeliveryControl` and `AreaNameModal` are its parts.
- `components/LocationTreePicker.tsx` — the multi-select picker; `LocationTreeNode.tsx` (lazy tree),
  `LocationSearchResults.tsx` and `SelectedLocationChips.tsx` are its parts.
- `index.ts` — exports `LocationTreePicker`, its props type and `SelectedLocation` for other features.

## LocationTreePicker

```tsx
<LocationTreePicker
  selectedLocations={[{ id, label }]}
  onChange={(next) => ...}
  disabledLocationIds={["..."]}
  renderSelectionExtra={(location) => <ExcludeToggle location={location} />}
/>
```

Any level is selectable (province, district, municipality, area). Children load when a node is expanded; the search box
queries `/locations/search` (municipalities and areas only). Chosen places show as removable chips; `renderSelectionExtra`
renders extra controls inside each chip so a later include/exclude toggle needs no change to the picker.
`disabledLocationIds` greys out places that can't be chosen (already-selected places stay uncheckable-off).

## Funnel

**User-facing:** staff open Delivery zones, then Locations, and drill from All provinces down to a municipality. There
they add an area (name only), rename it or deactivate it after confirming. Official places show "Official, read-only". Provinces, districts and municipalities carry a Delivery switch
with a label: "Delivery on", "Delivery off", or "Off because <place> is off" when an ancestor is off. Turning a
province off asks for confirmation; districts and cities switch immediately. Read-only staff see the label only.
Above the list a search box finds a city or area from 2 letters: inside a province it searches only that province, at
the top it searches the country. Choosing a result opens the place's parent (e.g. Bagmati, Lalitpur), highlights the row
for a few seconds and moves keyboard focus to it, so its Delivery switch and actions are right there. Escape or the clear
button empties the search. Switched-off and deactivated places are found too.
In a zone editor they tick places in the tree or search for them, and see them as chips.

**Technical:** the page search is `LocationManageSearch` → `useManagedLocationSearch` → `GET /locations/manage/search`; a
choice runs `useRevealLocation`, which fetches each ancestor's managed listing in turn and sets the trail from them.
`routes/_authenticated.delivery-zones.locations.tsx` → `LocationsPage` → hooks → `locationsApi` →
`apiClient` → `/api/locations`. The picker: `LocationTreePicker` → `LocationTreeBranch`/`LocationSearchResults` →
`useLocationChildren`/`useLocationSearch` → `locationsApi`.

## Non-obvious rationale

- The page is a sub-route of Delivery zones and inherits its `delivery-zones` navigation access and `orders:manage`
  permission for the write buttons, so no new navigation key was needed.
- The Locations page reads `GET /api/locations/manage`, which also returns deactivated places with `isActive: false`.
  Inactive areas always render dimmed with a Reactivate button, so one can be found again later; the picker keeps
  using the public, active-only listing. Every area mutation invalidates all location queries.
- Page search uses the staff route, not the public one, because the public search hides deactivated areas and staff
  must be able to find them to reactivate. The trail is rebuilt from the managed listings (not the search `path`) so
  each trail entry carries its real delivery state for the "Off because ..." labels.
- Labels for tree selections are built from the browsed ancestors with the same rule as the API, so a chip reads
  "Godawari, Lalitpur" whether it came from the tree or from search.
- Delivery is a per-place switch (`isDeliveryEnabled`) and the API also returns the effective `isDeliverable` (the place
  and every ancestor on). A place whose own switch is on but whose ancestor is off keeps its switch on and is labelled
  with the ancestor's name from the browse trail; turning the ancestor back on restores it. The list is refetched after
  each change rather than patched optimistically, and switches are disabled while a change is in flight.
