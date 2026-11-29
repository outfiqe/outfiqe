import { prisma } from "#db/prisma.js";
import { LocationLevel } from "#generated/prisma/enums.js";
import { normalizeLocationName } from "#modules/locations/location.utils.js";

export const findSeededDistrict = (name: string) =>
  prisma.location.findFirstOrThrow({
    where: { level: LocationLevel.DISTRICT, name, sourceCode: { not: null } },
  });

export const findSeededMunicipality = async (shortName: string, districtName: string) => {
  const district = await findSeededDistrict(districtName);
  return prisma.location.findFirstOrThrow({
    where: {
      level: LocationLevel.MUNICIPALITY,
      parentId: district.id,
      shortName,
      sourceCode: { not: null },
    },
  });
};

export const createArea = async (municipalityId: string, name: string) => {
  const parent = await prisma.location.findUniqueOrThrow({ where: { id: municipalityId } });
  return prisma.location.create({
    data: {
      countryCode: parent.countryCode,
      level: LocationLevel.AREA,
      parentId: parent.id,
      ancestorIds: [...parent.ancestorIds, parent.id],
      name,
      shortName: name,
      nameNormalized: normalizeLocationName(name),
    },
  });
};
