import type { LocationView } from "../api/locationsSchemas";

export const describeWhereLocationSits = ({ path }: LocationView): string =>
  path
    .map(({ shortName }) => shortName)
    .reverse()
    .join(", ");

const PROVINCE_TRAIL_INDEX = 0;

export const findProvinceIdOfTrail = (trail: { id: string }[]): string | null =>
  trail.at(PROVINCE_TRAIL_INDEX)?.id ?? null;
