import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import type { LocationLevel } from "#generated/prisma/enums.js";
import type { DbClient } from "#types/db.types.js";

import { SELECTABLE_LOCATION_LEVELS } from "./location.constants.js";
import type { LocationPathEntry } from "./location.types.js";

const NO_REMAINING_SLOTS = 0;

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

const selectableMatches = (
  countryCode: string,
  where: Prisma.LocationWhereInput,
): Prisma.LocationWhereInput => ({
  countryCode,
  isActive: true,
  level: { in: SELECTABLE_LOCATION_LEVELS },
  ...where,
});

const alphabetically = [
  { nameNormalized: "asc" },
  { id: "asc" },
] satisfies Prisma.LocationOrderByWithRelationInput[];

export const locationRepository = {
  async searchSelectable(query: string, limit: number, countryCode: string) {
    const prefixMatches = await prisma.location.findMany({
      where: selectableMatches(countryCode, { nameNormalized: { startsWith: query } }),
      select: nodeSelect,
      orderBy: alphabetically,
      take: limit,
    });

    const remainingSlots = limit - prefixMatches.length;
    if (remainingSlots <= NO_REMAINING_SLOTS) return prefixMatches;

    const infixMatches = await prisma.location.findMany({
      where: selectableMatches(countryCode, {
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
        _count: { select: { children: { where: activeOnly } } },
      },
      orderBy: [{ shortName: "asc" }, { id: "asc" }],
    });
    return children.map(({ _count, ...node }) => ({ ...node, listedChildCount: _count.children }));
  },

  async findById(id: string, client: DbClient = prisma) {
    return client.location.findUnique({
      where: { id },
      select: { ...nodeSelect, isActive: true, sourceCode: true, countryCode: true },
    });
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
    changes: { name?: string; nameNormalized?: string; shortName?: string; isActive?: boolean },
  ) {
    return prisma.location.update({ where: { id }, data: changes, select: nodeSelect });
  },
};
