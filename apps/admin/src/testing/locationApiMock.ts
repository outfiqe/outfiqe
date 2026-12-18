import { mswServer } from "@test/integration/msw/server";
import { http, HttpResponse } from "msw";

export const LOCATION_API_BASE = "http://localhost:3000/api";
export const ROOT_PARENT_KEY = "root";

type LocationChildFixture = {
  id: string;
  level: "PROVINCE" | "DISTRICT" | "MUNICIPALITY" | "AREA";
  name: string;
  shortName: string;
  nameNe: string | null;
  hasChildren: boolean;
  isActive: boolean;
  isDeliveryEnabled: boolean;
  isDeliverable: boolean;
};

type LocationViewFixture = Omit<
  LocationChildFixture,
  "hasChildren" | "isActive" | "isDeliveryEnabled" | "isDeliverable"
> & {
  label: string;
  path: { id: string; level: LocationChildFixture["level"]; shortName: string }[];
};

export const okEnvelope = (data: unknown) =>
  HttpResponse.json({ success: true, message: "ok", data });

export const failureEnvelope = (message: string, status: number) =>
  HttpResponse.json({ success: false, message }, { status });

export const locationChild = (
  overrides: Partial<LocationChildFixture> = {},
): LocationChildFixture => ({
  id: "province-bagmati",
  level: "PROVINCE",
  name: "Bagmati Province",
  shortName: "Bagmati",
  nameNe: null,
  hasChildren: true,
  isActive: true,
  isDeliveryEnabled: true,
  isDeliverable: true,
  ...overrides,
});

export const locationView = (
  overrides: Partial<LocationViewFixture> = {},
): LocationViewFixture => ({
  id: "municipality-godawari",
  level: "MUNICIPALITY",
  name: "Godawari Municipality",
  shortName: "Godawari",
  nameNe: null,
  label: "Godawari, Lalitpur",
  path: [{ id: "district-lalitpur", level: "DISTRICT", shortName: "Lalitpur" }],
  ...overrides,
});

const childrenListingHandler =
  (childrenByParentId: () => Record<string, LocationChildFixture[]>) =>
  ({ request }: { request: Request }) => {
    const parentId = new URL(request.url).searchParams.get("parentId") ?? ROOT_PARENT_KEY;
    return okEnvelope({ locations: childrenByParentId()[parentId] ?? [] });
  };

export const stubLocationChildren = (childrenByParentId: Record<string, LocationChildFixture[]>) =>
  mswServer.use(
    http.get(
      `${LOCATION_API_BASE}/locations`,
      childrenListingHandler(() => childrenByParentId),
    ),
  );

export const stubManagedLocationChildren = (
  childrenByParentId: () => Record<string, LocationChildFixture[]>,
) =>
  mswServer.use(
    http.get(`${LOCATION_API_BASE}/locations/manage`, childrenListingHandler(childrenByParentId)),
  );

export const stubLocationSearch = (matches: LocationViewFixture[]) =>
  mswServer.use(
    http.get(`${LOCATION_API_BASE}/locations/search`, () => okEnvelope({ locations: matches })),
  );

export const stubManagedLocationSearch = (
  matchesFor: (searchParams: URLSearchParams) => LocationViewFixture[],
) =>
  mswServer.use(
    http.get(`${LOCATION_API_BASE}/locations/manage/search`, ({ request }) =>
      okEnvelope({ locations: matchesFor(new URL(request.url).searchParams) }),
    ),
  );
