import { BrandRole, UserRole } from "../src/generated/prisma/enums.js";
import { prisma } from "../src/shared/db/prisma.js";
import { slugifyHandle } from "../src/shared/utils/handle.utils.js";
import { hashPassword } from "../src/shared/utils/password.utils.js";

const DEMO_BRAND_OWNER_PASSWORD = "demo-password-123";
const OWNER_PHONE_DIGITS = 5;

type SeededBrand = { id: string; name: string };

const toOwnerHandle = (brandName: string) => slugifyHandle(`${brandName} Owner`);

const toOwnerPhone = (brandIndex: number) =>
  `+9779830${String(brandIndex).padStart(OWNER_PHONE_DIGITS, "0")}`;

export const seedBrandOwners = async (
  brands: SeededBrand[],
  brandNamesOwnedElsewhere: ReadonlySet<string>,
) => {
  const passwordHash = await hashPassword(DEMO_BRAND_OWNER_PASSWORD);

  for (const [brandIndex, { id: brandId, name: brandName }] of brands.entries()) {
    if (brandNamesOwnedElsewhere.has(brandName)) continue;

    const handle = toOwnerHandle(brandName);
    const ownerEmail = `owner-${handle}@example.com`;
    const owner = await prisma.user.upsert({
      where: { email: ownerEmail },
      update: {},
      create: {
        email: ownerEmail,
        name: `${brandName} Owner`,
        handle,
        phone: toOwnerPhone(brandIndex),
        passwordHash,
        role: UserRole.BRAND_OWNER,
        emailVerified: true,
      },
    });
    await prisma.brandMembership.upsert({
      where: { userId_brandId: { userId: owner.id, brandId } },
      update: {},
      create: { userId: owner.id, brandId, role: BrandRole.OWNER },
    });
  }
};
