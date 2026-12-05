import { prisma } from "#db/prisma.js";
import { Prisma } from "#generated/prisma/client.js";
import type { LocationLevel } from "#generated/prisma/enums.js";
import type { DbClient } from "#types/db.types.js";

import { SELECTABLE_LOCATION_LEVELS } from "./location.constants.js";
import type { LocationCityRecord, LocationPathEntry } from "./location.types.js";

const NO_REMAINING_SLOTS = 0;

const EFFECTIVELY_DELIVERABLE_SQL = Prisma.sql`(
  place.is_delivery_enabled
  AND NOT EXISTS (
    SELECT 1 FROM locations AS ancestor
    WHERE ancestor.id = ANY(place.ancestor_ids) AND NOT ancestor.is_delivery_enabled
  )
)`;

const nodeSelect = {
  id: true,
  level: true,
  name: true,
  shortName: true,
  nameNe: true,
  ancestorIds: true,
} satisfies Prisma.LocationSelect;

const pathEntrySelect = {
  id: true,
  level: true,
  shortName: true,
} satisfies Prisma.LocationSelect;

type SelectableSearchScope = {
  includeInactive: boolean;
  provinceId?: string | undefined;
};

const selectableMatches = (
  countryCode: string,
  { includeInactive, provinceId }: SelectableSearchScope,
  where: Prisma.LocationWhereInput,
): Prisma.LocationWhereInput => ({
  countryCode,
  level: { in: SELECTABLE_LOCATION_LEVELS },
  ...(includeInactive ? {} : { isActive: true }),
  ...(provinceId === undefined ? {} : { ancestorIds: { has: provinceId } }),
  ...where,
});

const alphabetically = [
  { nameNormalized: "asc" },
  { id: "asc" },
] satisfies Prisma.LocationOrderByWithRelationInput[];

export const locationRepository = {
  async searchSelectable(
    query: string,
    limit: number,
    countryCode: string,
    scope: SelectableSearchScope,
  ) {
    const prefixMatches = await prisma.location.findMany({
      where: selectableMatches(countryCode, scope, { nameNormalized: { startsWith: query } }),
      select: nodeSelect,
      orderBy: alphabetically,
      take: limit,
    });

    const remainingSlots = limit - prefixMatches.length;
    if (remainingSlots <= NO_REMAINING_SLOTS) return prefixMatches;

    const infixMatches = await prisma.location.findMany({
      where: selectableMatches(countryCode, scope, {
        nameNormalized: { contains: query },
        NOT: { nameNormalized: { startsWith: query } },
      }),
      select: nodeSelect,
      orderBy: alphabetically,
      take: remainingSlots,
    });

    return [...prefixMatches, ...infixMatches];
  },

  async listChildren(
    parentId: string | null,
    countryCode: string,
    { includeInactive }: { includeInactive: boolean },
  ) {
    const activeOnly: Prisma.LocationWhereInput = includeInactive ? {} : { isActive: true };
    const children = await prisma.location.findMany({
      where: { countryCode, parentId, ...activeOnly },
      select: {
        ...nodeSelect,
        isActive: true,
        isDeliveryEnabled: true,
        _count: { select: { children: { where: activeOnly } } },
      },
      orderBy: [{ shortName: "asc" }, { id: "asc" }],
    });
    return children.map(({ _count, ...node }) => ({ ...node, listedChildCount: _count.children }));
  },

  async findById(id: string, client: DbClient = prisma) {
    return client.location.findUnique({
      where: { id },
      select: {
        ...nodeSelect,
        isActive: true,
        isDeliveryEnabled: true,
        sourceCode: true,
        countryCode: true,
      },
    });
  },

  async findDeliverability(ids: string[]): Promise<Map<string, boolean>> {
    const rows = await prisma.$queryRaw<{ id: string; isDeliverable: boolean }[]>(Prisma.sql`
      SELECT place.id, ${EFFECTIVELY_DELIVERABLE_SQL} AS "isDeliverable"
      FROM locations AS place
      WHERE place.id = ANY(${ids}::uuid[])
    `);
    return new Map(rows.map(({ id, isDeliverable }) => [id, isDeliverable]));
  },

  async listCitiesInProvince(
    provinceId: string,
    countryCode: string,
  ): Promise<LocationCityRecord[]> {
    return prisma.$queryRaw<LocationCityRecord[]>(Prisma.sql`
      SELECT
        place.id,
        place.name,
        place.short_name AS "shortName",
        place.name_ne AS "nameNe",
        district.id AS "districtId",
        district.short_name AS "districtName",
        ${EFFECTIVELY_DELIVERABLE_SQL} AS "isDeliverable"
      FROM locations AS place
      LEFT JOIN locations AS district ON district.id = place.parent_id
      WHERE place.level = 'MUNICIPALITY'
        AND place.is_active
        AND place.country_code = ${countryCode}
        AND ${provinceId}::uuid = ANY(place.ancestor_ids)
      ORDER BY place.short_name ASC, place.id ASC
    `);
  },

  async findNodesByIds(ids: string[]) {
    return prisma.location.findMany({ where: { id: { in: ids } }, select: nodeSelect });
  },

  async findAssignmentStatesByIds(ids: string[]) {
    return prisma.location.findMany({
      where: { id: { in: ids } },
      select: { id: true, isActive: true, countryCode: true },
    });
  },

  async findPathEntries(ids: string[]): Promise<LocationPathEntry[]> {
    return prisma.location.findMany({ where: { id: { in: ids } }, select: pathEntrySelect });
  },

  async createArea(input: {
    countryCode: string;
    parentId: string;
    ancestorIds: string[];
    name: string;
    nameNormalized: string;
    level: LocationLevel;
  }) {
    return prisma.location.create({
      data: { ...input, shortName: input.name },
      select: nodeSelect,
    });
  },

  async update(
    id: string,
    changes: {
      name?: string;
      nameNormalized?: string;
      shortName?: string;
      isActive?: boolean;
      isDeliveryEnabled?: boolean;
    },
  ) {
    return prisma.location.update({ where: { id }, data: changes, select: nodeSelect });
  },
};
