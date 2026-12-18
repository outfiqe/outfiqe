import { beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "#db/prisma.js";
import {
  STAFF_OWN_BRAND_PURCHASE_ATTEMPT,
  STAFF_OWN_BRAND_SWAP_ATTEMPT,
} from "#modules/brand-activity/brand-activity.constants.js";

import {
  assertNotAddingOwnBrandProductsToBag,
  assertNotBuyingOwnBrand,
  assertNotSwappingInOwnBrand,
} from "./own-brand-work.utils.js";

const { listBrandIdsUserWorksFor, listBrandIdsUserWorksForAmongProducts, recordDeniedAccess } =
  vi.hoisted(() => ({
    listBrandIdsUserWorksFor: vi.fn(),
    listBrandIdsUserWorksForAmongProducts: vi.fn(),
    recordDeniedAccess: vi.fn(),
  }));

vi.mock("#db/prisma.js", () => ({ prisma: {} }));

vi.mock("#modules/brands/brand.repository.js", () => ({
  brandRepository: { listBrandIdsUserWorksFor, listBrandIdsUserWorksForAmongProducts },
}));

vi.mock("#modules/brand-activity/brand-activity.recorder.js", () => ({
  brandActivityRecorder: { recordDeniedAccess },
}));

const USER_ID = "user-id";
const OWN_BRAND_ID = "own-brand-id";
const OTHER_BRAND_ID = "other-brand-id";
const PRODUCT_ID = "product-id";
const CLIENT = prisma;

const PURCHASE_REFUSED = { code: "STAFF_OWN_BRAND_PURCHASE", status: 403 };
const SWAP_REFUSED = { code: "STAFF_OWN_BRAND_SWAP", status: 403 };

beforeEach(() => {
  listBrandIdsUserWorksFor.mockReset();
  listBrandIdsUserWorksForAmongProducts.mockReset();
  recordDeniedAccess.mockReset();
});

describe("assertNotBuyingOwnBrand", () => {
  it("passes when the user works for none of the brands", async () => {
    listBrandIdsUserWorksFor.mockResolvedValue([]);

    await expect(
      assertNotBuyingOwnBrand(USER_ID, [OTHER_BRAND_ID], CLIENT),
    ).resolves.toBeUndefined();

    expect(recordDeniedAccess).not.toHaveBeenCalled();
  });

  it("skips the lookup for an empty brand list", async () => {
    await assertNotBuyingOwnBrand(USER_ID, [], CLIENT);

    expect(listBrandIdsUserWorksFor).not.toHaveBeenCalled();
  });

  it("refuses and records the attempt for each brand they work for", async () => {
    listBrandIdsUserWorksFor.mockResolvedValue([OWN_BRAND_ID]);

    await expect(
      assertNotBuyingOwnBrand(USER_ID, [OWN_BRAND_ID, OTHER_BRAND_ID], CLIENT),
    ).rejects.toMatchObject(PURCHASE_REFUSED);

    expect(listBrandIdsUserWorksFor).toHaveBeenCalledWith(
      USER_ID,
      [OWN_BRAND_ID, OTHER_BRAND_ID],
      CLIENT,
    );
    expect(recordDeniedAccess).toHaveBeenCalledExactlyOnceWith({
      brandId: OWN_BRAND_ID,
      userId: USER_ID,
      attemptedPermission: STAFF_OWN_BRAND_PURCHASE_ATTEMPT,
    });
  });
});

describe("assertNotAddingOwnBrandProductsToBag", () => {
  it("refuses when a product belongs to a brand they work for", async () => {
    listBrandIdsUserWorksForAmongProducts.mockResolvedValue([OWN_BRAND_ID]);

    await expect(assertNotAddingOwnBrandProductsToBag(USER_ID, [PRODUCT_ID])).rejects.toMatchObject(
      PURCHASE_REFUSED,
    );
  });

  it("passes when no product belongs to their brand", async () => {
    listBrandIdsUserWorksForAmongProducts.mockResolvedValue([]);

    await expect(
      assertNotAddingOwnBrandProductsToBag(USER_ID, [PRODUCT_ID]),
    ).resolves.toBeUndefined();
  });

  it("skips the lookup when there are no products", async () => {
    await assertNotAddingOwnBrandProductsToBag(USER_ID, []);

    expect(listBrandIdsUserWorksForAmongProducts).not.toHaveBeenCalled();
  });
});

describe("assertNotSwappingInOwnBrand", () => {
  it("refuses with the swap code and records a swap attempt", async () => {
    listBrandIdsUserWorksFor.mockResolvedValue([OWN_BRAND_ID]);

    await expect(assertNotSwappingInOwnBrand(USER_ID, OWN_BRAND_ID, CLIENT)).rejects.toMatchObject(
      SWAP_REFUSED,
    );

    expect(recordDeniedAccess).toHaveBeenCalledExactlyOnceWith({
      brandId: OWN_BRAND_ID,
      userId: USER_ID,
      attemptedPermission: STAFF_OWN_BRAND_SWAP_ATTEMPT,
    });
  });

  it("passes for a brand they do not work for", async () => {
    listBrandIdsUserWorksFor.mockResolvedValue([]);

    await expect(
      assertNotSwappingInOwnBrand(USER_ID, OTHER_BRAND_ID, CLIENT),
    ).resolves.toBeUndefined();
  });
});
