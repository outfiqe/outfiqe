import type { LocationCity, LocationView } from "../schemas/locationSchemas";

export type ProvinceChoice = {
  anchorLocationId: string | null;
  provinceId: string | null;
};

export type CityRow = LocationCity & { shouldShowDistrict: boolean };

export const findProvinceId = (location: LocationView | undefined): string | null =>
  location?.path.find(({ level }) => level === "PROVINCE")?.id ?? null;

export const resolveProvinceId = (
  choice: ProvinceChoice | null,
  currentLocationId: string | null,
  currentProvinceId: string | null,
): string | null => {
  const isChoiceCurrent =
    choice !== null &&
    (choice.anchorLocationId === currentLocationId || currentLocationId === null);
  return isChoiceCurrent ? choice.provinceId : currentProvinceId;
};

export const toCityRows = (cities: LocationCity[], query: string): CityRow[] => {
  const normalizedQuery = query.trim().toLowerCase();
  const seenShortNames = new Set<string>();
  const sharedShortNames = new Set<string>();
  for (const { shortName } of cities) {
    if (seenShortNames.has(shortName)) sharedShortNames.add(shortName);
    seenShortNames.add(shortName);
  }
  return cities
    .filter(({ label }) => label.toLowerCase().includes(normalizedQuery))
    .map((city) => ({
      ...city,
      shouldShowDistrict: sharedShortNames.has(city.shortName) && city.districtName !== null,
    }));
};
