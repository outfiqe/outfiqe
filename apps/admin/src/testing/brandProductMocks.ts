import { mswServer } from "@test/integration/msw/server";
import { http } from "msw";

import { API_BASE, respondWithData } from "./brandWorkspaceMock";

export const PRODUCT_TYPES_URL = `${API_BASE}/product-types/assignable`;
export const CATEGORIES_URL = `${API_BASE}/categories`;
export const SIZE_STANDARDS_URL = `${API_BASE}/size-standards`;

export const PICKUP_LOCATIONS_URL = `${API_BASE}/logistics/brand/pickup-locations`;
export const AUDIENCE_SUMMARY_URL = `${API_BASE}/products/mine/audience-summary`;
export const BUSINESS_DETAILS_URL = `${API_BASE}/brand-compliance/me`;

export const buildPickupLocationResponse = (overrides: Record<string, unknown> = {}) => ({
  id: "pl-1",
  label: "Studio",
  contactName: "Studio Manager",
  contactPhone: "+9779812345678",
  address: "Jhamsikhel Road",
  landmark: null,
  locationId: "location-1",
  city: "Lalitpur",
  countryCode: "NP",
  latitude: null,
  longitude: null,
  openingNote: null,
  isDefault: true,
  isCoveredByOutfiqePickup: true,
  ...overrides,
});

export const TOPS_STANDARD = {
  id: "ss-1",
  name: "Tops",
  labels: [
    { id: "l-s", label: "S" },
    { id: "l-m", label: "M" },
  ],
};

export const serveProductOptions = ({
  standards = [TOPS_STANDARD],
}: { standards?: unknown[] } = {}) =>
  mswServer.use(
    http.get(AUDIENCE_SUMMARY_URL, () => respondWithData({ unlabelledCount: 0 })),
    http.get(PRODUCT_TYPES_URL, () =>
      respondWithData([
        { id: "t-1", slug: "shirt", label: "Shirt", supportsFitRanges: true },
        { id: "t-2", slug: "jacket", label: "Jacket", supportsFitRanges: true },
        { id: "t-3", slug: "bag", label: "Bag", supportsFitRanges: false },
      ]),
    ),
    http.get(CATEGORIES_URL, () =>
      respondWithData([
        { id: "c-1", slug: "men", name: "Men" },
        { id: "c-2", slug: "summer", name: "Summer" },
      ]),
    ),
    http.get(SIZE_STANDARDS_URL, () => respondWithData(standards)),
    http.get(PICKUP_LOCATIONS_URL, () =>
      respondWithData({ pickupLocations: [buildPickupLocationResponse()] }),
    ),
    http.get(BUSINESS_DETAILS_URL, () => respondWithData({ verification: { status: "VERIFIED" } })),
  );

export const buildBrandProductResponse = (overrides: Record<string, unknown> = {}) => ({
  id: "p-1",
  name: "Linen shirt",
  price: 2500,
  effectivePrice: 2500,
  imageUrl: "https://img.test/a.jpg",
  imageUrls: ["https://img.test/a.jpg"],
  lowStock: false,
  isSoldOut: false,
  status: "APPROVED",
  type: "shirt",
  categories: ["Men"],
  categorySlugs: ["men"],
  audience: "MEN",
  isStretchable: null,
  isThrift: false,
  thriftConditionRating: null,
  thriftConditionNotes: null,
  sizes: [
    { id: "s-m", label: "M", stock: 4, fitRange: null },
    { id: "s-l", label: "L", stock: 2, fitRange: null },
  ],
  description: "Soft linen",
  material: "Linen",
  countryOfOrigin: "Nepal",
  careInstructions: null,
  warrantyTerms: null,
  manufacturerName: null,
  ...overrides,
});
