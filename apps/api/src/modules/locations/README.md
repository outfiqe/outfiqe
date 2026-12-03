# locations

## Purpose

A hierarchical location master for Nepal: province, district, municipality and an optional
neighbourhood ("area") that staff add under a municipality. Delivery zone pricing, hub pickup coverage, courier delivery coverage, addresses, carts and pickup
locations all hang off these nodes. Typed city names are gone: the `city` text stored beside a
`locationId` is only a label snapshot of the chosen place.

## Structure

- `location.routes.ts` — `/api/locations`.
  - Public, rate-limited per IP (`locations-public-lookup`):
    - `GET /search?q=&limit=&countryCode=` — selectable (municipality or area), active nodes whose
      lower-cased short name contains the query.
    - `GET /?parentId=&countryCode=` — active children of a node; provinces when `parentId` is left out.
      Every child carries `isDeliverable`.
    - `GET /cities?provinceId=&countryCode=` — `{ cities: [{ id, name, shortName, label, districtName,
isDeliverable }] }`: the active municipalities of a province in one call, sorted by short name.
      The location picker's second step; undeliverable cities are listed too so shoppers can see why
      they are greyed out.
    - `GET /:locationId` — one node.
  - Staff (`platformGuards.ordersManage`, rate-limited per user): `GET /manage?parentId=&countryCode=`
    lists children including deactivated ones (same shape as `GET /`, every child carries `isActive`),
    `GET /manage/search?q=&limit=&provinceId=&countryCode=` is the same match as the public search but also
    returns deactivated places and, when `provinceId` is given, only places under that province
    (`ancestor_ids` containment),
    `POST /` adds an area, `PATCH /:locationId` renames an area, switches a node on or off
    (`isActive`) and/or turns delivery to it on or off (`isDeliveryEnabled`, also allowed on seeded
    provinces, districts and municipalities). Manage children carry `isDeliveryEnabled` (the node's
    own switch) and `isDeliverable` (the effective state).
- `location.controller.ts` — reads validated input and sends the response.
- `location.service.ts` — `locationService`. Besides the endpoints' logic it exports the helpers later
  modules build on: `findSelectableLocation(locationId)` (`{ locationId, label, countryCode }`, or `422 LOCATION_NOT_SELECTABLE` unless the node exists, is active and is a municipality or area; brand pickup locations and brand applications use it, because the delivery switch only decides where shoppers can receive orders, not where a brand may be), `resolveSelectableLocation(locationId)` (the same plus `422 LOCATION_NOT_DELIVERABLE` when delivery is switched off for the place or any ancestor; shopper addresses, the bag and checkout use it and keep `locationId` plus the label as `city`), `findChain(locationId)` (ids ordered self, parent, ..., province), `findChains(locationIds)` (the same for many, one query),
  `422 LOCATION_NOT_DELIVERABLE` ("We don't deliver to X yet.") when delivery is switched off for the
  place or any ancestor), `describeSelectableLocation(locationId)` (the same checks without the delivery
  refusal, plus `isDeliverable`; the checkout coverage check uses it so a disabled place reports
  `isAreaServed: false`), `isDeliverable(locationId)`, `findPlacement(locationId)` (that chain plus the country), `describe(locationId)` (`{ id, level, label, path }`),
  `describeMany(locationIds)` (batched) and `findAssignmentStates(locationIds)` (active flag and country, used by delivery-zones).
- `location.repository.ts` — Prisma queries. Search is two ORM queries (prefix matches, then the other
  contains-matches) so prefix hits always come first.
- `location.utils.ts` — `toShortName`, `normalizeLocationName`, `toLocationLabel`, the view mappers and
  `pickNearestAssignment`.
- `location.constants.ts`, `location.errors.ts`, `location.schemas.ts`, `location.types.ts`.

## Funnel

**User-facing:** a shopper types a few letters of their area in an address or delivery-check field and
picks "Godawari, Lalitpur" from the suggestions; browsing by province, district and municipality uses
the children listing. Staff add a missing neighbourhood under a municipality, and can switch any node
off.

**Technical:** `location.routes.ts` → `location.controller.ts` → `locationService` →
`locationRepository` → Postgres (`locations`). Each node stores its `ancestorIds` (province first), so
a result's `path` and `label` come from one extra query over the union of its ancestors, never one per
node.

## Non-obvious rationale

- **Reference data ships in a data migration** (`seed_nepal_locations`), not a seed script, so
  `prisma migrate deploy` gives production the rows and the migrated integration-test template DB gets
  them too. The SQL was generated once from `prisma/seed-data/nepal-locations.json` and joins parents by
  `source_code`. The JSON is kept in the repo as the readable source of the data. It comes from
  https://github.com/sagautam5/local-states-nepal (MIT License, Copyright (c) 2020 Sagar Gautam):
  7 provinces, 77 districts, 753 municipalities.
- **Seeded nodes are identified by `source_code`** (P/D/M codes from that dataset); staff-added areas
  have none. Seeded nodes can be switched off but not renamed (`409 SEEDED_LOCATION_READ_ONLY`).
- **Delivery switch is inherited.** A place is deliverable only when its own `is_delivery_enabled` and
  every ancestor's are true, so switching a province off switches all its cities off with no row
  rewrites. The rule is one SQL fragment in `location.repository.ts` (over the GIN-indexed
  `ancestor_ids`), shared by the cities listing and `findDeliverability`. Child listings combine the
  child's own flag with the parent's effective state.
- **Sibling names are unique** per parent (`parentId`, `nameNormalized`); a clash is
  `409 LOCATION_NAME_TAKEN`, mapped from the database constraint rather than a read-then-write check.
- **Integration tests keep the table.** `resetDatabase()` skips `locations`, deletes staff-added rows and
  re-activates nodes instead (see `../../testing/README.md`).
- **`pickNearestAssignment(chainIds, assignmentsByLocationId)`** returns the assignment of the first id in
  the chain, so a later coverage or pricing rule set on a district applies to every municipality under
  it unless the municipality has its own.
- **Search index:** `name_normalized` carries a trigram GIN index (the repo's convention for contains
  searches) instead of a plain btree, because search is a contains match.
- **Staff listing is a separate route, not a flag.** Public `GET /` has no authentication, so an
  `includeInactive` flag would need conditional guards that route audits cannot see. `GET /manage` carries
  the real `ordersManage` guard, and its `hasChildren` counts inactive children too. The admin Locations
  page uses it so a deactivated area can always be found again and reactivated.
- **Known follow-up:** search and the children listing filter `isActive` on the node itself only.
  Deactivating a municipality does not hide its areas.
