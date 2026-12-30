import { randomUUID } from "node:crypto";

import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BrandPermission } from "#constants/enums/brand-permission.enum.js";
import { prisma } from "#db/prisma.js";
import { eventBus } from "#events/event-bus.js";
import {
  BrandActivityAction,
  BrandActivityOutcome,
  BrandRole,
  CreatorStatus,
  DiscountType,
  FulfilmentStatus,
  MembershipStatus,
  PaymentMethod,
  PaymentStatus,
  ProductStatus,
  UserRole,
} from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";
import { SELF_DEALING_ATTEMPT } from "#modules/brand-activity/brand-activity.constants.js";
import { productDiscountService } from "#modules/products/discounts/discount.service.js";
import { redis } from "#redis/redis.client.js";
import { giveBrandBusinessDetails } from "#test/integration/brand-compliance-fixtures.js";
import {
  createBrand,
  createBrandOwner,
  seedOrganization,
} from "#test/integration/crm-access-fixtures.js";
import { makeBrandPickupReady } from "#test/integration/hub-fixtures.js";
import { createBuyer } from "#test/integration/order-fixtures.js";
import { createSizeStandard, ensureProductType } from "#test/integration/product-fixtures.js";
import { createRefundableOrder } from "#test/integration/refund-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import { uniquePhone } from "#test/integration/unique-values.js";

const FORBIDDEN_STATUS = 403;
const OK_STATUS = 200;
const CREATED_STATUS = 201;
const PRODUCT_PRICE = 1_500;
const CHANGED_PRODUCT_PRICE = 1_800;
const PERMISSION_DENIED_CODE = "BRAND_PERMISSION_DENIED";
const SELF_DEALING_CODE = "BRAND_SELF_DEALING";
const WORKSPACE_BRAND_FIELDS = ["avatarUrl", "bannerUrl", "contactName", "id", "name"];
const MAIN_SITE_HOST = "localhost";
const PICKUP_LOCATIONS_PATH = "/api/logistics/brand/pickup-locations";

beforeEach(async () => {
  await redis.flushdb();
  vi.spyOn(eventBus, "publish").mockReset().mockResolvedValue(undefined);
});

const bearerFor = (userId: string, role: UserRole) =>
  `Bearer ${generateTokenpair({ sub: userId, role }).accessToken}`;

const createRoleWithPermissions = (organizationId: string, permissionKeys: string[]) =>
  prisma.role.create({
    data: {
      organizationId,
      name: `Role ${randomUUID().slice(0, 8)}`,
      permissions: { create: permissionKeys.map((permissionKey) => ({ permissionKey })) },
    },
  });

const setUpBrandWorkspace = async (brandId?: string) => {
  const brand = brandId
    ? await prisma.brand.findUniqueOrThrow({ where: { id: brandId } })
    : await createBrand(`Workspace Atelier ${randomUUID().slice(0, 8)}`);
  const owner = await createBrandOwner(brand.id);
  const { organization, adminRole } = await seedOrganization({ linkedBrandId: brand.id });
  const ownerMembership = await prisma.membership.create({
    data: { userId: owner.id, organizationId: organization.id, roleId: adminRole.id },
  });
  await prisma.organization.update({
    where: { id: organization.id },
    data: { superAdminMembershipId: ownerMembership.id },
  });
  return { brand, owner, organization };
};

type BrandWorkspace = Awaited<ReturnType<typeof setUpBrandWorkspace>>;

const addStaffMember = async (
  workspace: BrandWorkspace,
  permissionKeys: string[],
  status: MembershipStatus = MembershipStatus.ACTIVE,
) => {
  const staff = await createBuyer();
  const role = await createRoleWithPermissions(workspace.organization.id, permissionKeys);
  await prisma.membership.create({
    data: {
      userId: staff.id,
      organizationId: workspace.organization.id,
      roleId: role.id,
      status,
    },
  });
  return staff;
};

type HttpMethod = "get" | "post" | "patch";

const NEW_PRODUCT_PRICE = 3_200;
const NEW_PRODUCT_OPENING_STOCK = 4;

const inWorkspace = (
  workspace: BrandWorkspace,
  method: HttpMethod,
  path: string,
  userId: string,
  role: UserRole = UserRole.CUSTOMER,
) =>
  request(testApp)
    [method](path)
    .set("Host", `${workspace.organization.subdomain}.localhost`)
    .set("Authorization", bearerFor(userId, role));

const onMainSite = (method: HttpMethod, path: string, userId: string, role: UserRole) =>
  request(testApp)
    [method](path)
    .set("Host", MAIN_SITE_HOST)
    .set("Authorization", bearerFor(userId, role));

const postNewProduct = async (workspace: BrandWorkspace, staffUserId: string) => {
  await ensureProductType();
  await giveBrandBusinessDetails(workspace.brand.id);
  await makeBrandPickupReady(workspace.brand.id);
  const { sizeStandardId, standardLabelId } = await createSizeStandard(workspace.brand.id);
  const category = await prisma.category.create({
    data: { slug: `work-cat-${randomUUID().slice(0, 8)}`, name: "Workspace Category" },
  });
  return inWorkspace(workspace, "post", "/api/products", staffUserId).send({
    name: "Staff Created Jacket",
    audience: "UNISEX",
    price: NEW_PRODUCT_PRICE,
    type: "tops",
    categories: [category.slug],
    sizeStandardId,
    sizes: [{ standardLabelId, stock: NEW_PRODUCT_OPENING_STOCK }],
  });
};

const deniedEntriesFor = (brandId: string, userId: string) =>
  prisma.brandActivityLog.findMany({
    where: { brandId, actorUserId: userId, outcome: BrandActivityOutcome.DENIED },
  });

const createApprovedProduct = async (brandId: string) =>
  prisma.product.create({
    data: {
      brandId,
      name: "Workspace Kurta",
      price: PRODUCT_PRICE,
      productTypeId: await ensureProductType(),
      status: ProductStatus.APPROVED,
      imageUrl: `https://cdn.outfiqe.test/${randomUUID()}.jpg`,
    },
  });

describe("brand work reached from the main site", () => {
  it("refuses a shopper who works for a brand on every brand route", async () => {
    const workspace = await setUpBrandWorkspace();
    const staff = await addStaffMember(workspace, Object.values(BrandPermission));

    const response = await onMainSite("get", "/api/products/mine", staff.id, UserRole.CUSTOMER);

    expect(response.status).toBe(FORBIDDEN_STATUS);
  });

  it("keeps working for the brand owner exactly as before", async () => {
    const workspace = await setUpBrandWorkspace();

    const response = await onMainSite(
      "get",
      "/api/products/mine",
      workspace.owner.id,
      UserRole.BRAND_OWNER,
    );

    expect(response.status).toBe(OK_STATUS);
  });

  it("still returns the full brand record to the owner", async () => {
    const workspace = await setUpBrandWorkspace();

    const response = await onMainSite(
      "get",
      "/api/brands/me",
      workspace.owner.id,
      UserRole.BRAND_OWNER,
    );

    expect(response.status).toBe(OK_STATUS);
    expect(response.body.data.membershipRole).toBe(BrandRole.OWNER);
    expect(response.body.data.brand.email).toBe(workspace.brand.email);
  });
});

describe("brand work inside the workspace", () => {
  it("lets a staff member use the areas their role grants", async () => {
    const workspace = await setUpBrandWorkspace();
    const staff = await addStaffMember(workspace, [
      BrandPermission.OVERVIEW_VIEW,
      BrandPermission.PRODUCTS_VIEW,
      BrandPermission.PRODUCTS_EDIT,
    ]);

    const products = await inWorkspace(workspace, "get", "/api/products/mine", staff.id);
    const overview = await inWorkspace(workspace, "get", "/api/brands/me/overview", staff.id);
    const sizeStandard = await inWorkspace(workspace, "post", "/api/size-standards", staff.id).send(
      { name: "Workspace letters", labels: ["S", "M"] },
    );

    expect(products.status).toBe(OK_STATUS);
    expect(overview.status).toBe(OK_STATUS);
    expect(sizeStandard.status).toBe(CREATED_STATUS);
    const entry = await prisma.brandActivityLog.findFirstOrThrow({
      where: { brandId: workspace.brand.id, action: BrandActivityAction.SIZE_STANDARD_CREATED },
    });
    expect(entry.actorUserId).toBe(staff.id);
    expect(entry.actorBrandRole).toBe(BrandRole.STAFF);
  });

  it("records the owner as the owner when they work inside the workspace", async () => {
    const workspace = await setUpBrandWorkspace();

    const response = await inWorkspace(
      workspace,
      "post",
      "/api/size-standards",
      workspace.owner.id,
      UserRole.BRAND_OWNER,
    ).send({ name: "Owner letters", labels: ["S", "M"] });

    expect(response.status).toBe(CREATED_STATUS);
    const entry = await prisma.brandActivityLog.findFirstOrThrow({
      where: { brandId: workspace.brand.id, action: BrandActivityAction.SIZE_STANDARD_CREATED },
    });
    expect(entry.actorBrandRole).toBe(BrandRole.OWNER);
  });

  it("refuses an area the role does not grant and records the refusal", async () => {
    const workspace = await setUpBrandWorkspace();
    const staff = await addStaffMember(workspace, [BrandPermission.PRODUCTS_VIEW]);

    const response = await inWorkspace(
      workspace,
      "get",
      "/api/orders/brand/fulfilment-groups",
      staff.id,
    );

    expect(response.status).toBe(FORBIDDEN_STATUS);
    expect(response.body.code).toBe(PERMISSION_DENIED_CODE);
    const [entry] = await deniedEntriesFor(workspace.brand.id, staff.id);
    expect(entry?.attemptedPermission).toBe(BrandPermission.ORDERS_VIEW);
    expect(entry?.actorBrandRole).toBe(BrandRole.STAFF);
  });

  it("lets a member who manages pickup locations list them without the orders permission", async () => {
    const workspace = await setUpBrandWorkspace();
    const staff = await addStaffMember(workspace, [BrandPermission.PICKUP_LOCATIONS_MANAGE]);

    const response = await inWorkspace(workspace, "get", PICKUP_LOCATIONS_PATH, staff.id);

    expect(response.status).toBe(OK_STATUS);
    expect(await deniedEntriesFor(workspace.brand.id, staff.id)).toEqual([]);
  });

  it("refuses the pickup location list to a member with neither permission", async () => {
    const workspace = await setUpBrandWorkspace();
    const staff = await addStaffMember(workspace, [BrandPermission.PRODUCTS_VIEW]);

    const response = await inWorkspace(workspace, "get", PICKUP_LOCATIONS_PATH, staff.id);

    expect(response.status).toBe(FORBIDDEN_STATUS);
    const [entry] = await deniedEntriesFor(workspace.brand.id, staff.id);
    expect(entry?.attemptedPermission).toBe(BrandPermission.ORDERS_VIEW);
  });

  it("lets staff with only the create permission add a product but not edit one", async () => {
    const workspace = await setUpBrandWorkspace();
    const staff = await addStaffMember(workspace, [
      BrandPermission.PRODUCTS_VIEW,
      BrandPermission.PRODUCTS_CREATE,
    ]);
    const existingProduct = await createApprovedProduct(workspace.brand.id);

    const creation = await postNewProduct(workspace, staff.id);
    const update = await inWorkspace(
      workspace,
      "patch",
      `/api/products/${existingProduct.id}`,
      staff.id,
    ).send({ name: "Renamed Kurta" });

    expect(creation.status).toBe(CREATED_STATUS);
    expect(update.status).toBe(FORBIDDEN_STATUS);
    expect(update.body.code).toBe(PERMISSION_DENIED_CODE);
  });

  it("refuses to create a product for staff who can edit but not create", async () => {
    const workspace = await setUpBrandWorkspace();
    const staff = await addStaffMember(workspace, [
      BrandPermission.PRODUCTS_VIEW,
      BrandPermission.PRODUCTS_EDIT,
    ]);

    const creation = await postNewProduct(workspace, staff.id);

    expect(creation.status).toBe(FORBIDDEN_STATUS);
    expect(creation.body.code).toBe(PERMISSION_DENIED_CODE);
    const [entry] = await deniedEntriesFor(workspace.brand.id, staff.id);
    expect(entry?.attemptedPermission).toBe(BrandPermission.PRODUCTS_CREATE);
    expect(await prisma.product.count({ where: { brandId: workspace.brand.id } })).toBe(0);
  });

  it("asks for the price permission only when the price changes", async () => {
    const workspace = await setUpBrandWorkspace();
    const staff = await addStaffMember(workspace, [
      BrandPermission.PRODUCTS_VIEW,
      BrandPermission.PRODUCTS_EDIT,
    ]);
    const product = await createApprovedProduct(workspace.brand.id);

    const priceChange = await inWorkspace(
      workspace,
      "patch",
      `/api/products/${product.id}`,
      staff.id,
    ).send({ price: CHANGED_PRODUCT_PRICE });
    const nameChange = await inWorkspace(
      workspace,
      "patch",
      `/api/products/${product.id}`,
      staff.id,
    ).send({ name: "Renamed Kurta" });

    expect(priceChange.status).toBe(FORBIDDEN_STATUS);
    expect(priceChange.body.code).toBe(PERMISSION_DENIED_CODE);
    expect(nameChange.status).toBe(OK_STATUS);
    const stored = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(stored.price).toBe(PRODUCT_PRICE);
  });

  it("refuses a member who has been removed from the workspace", async () => {
    const workspace = await setUpBrandWorkspace();
    const removedStaff = await addStaffMember(
      workspace,
      [BrandPermission.PRODUCTS_VIEW],
      MembershipStatus.DEACTIVATED,
    );

    const response = await inWorkspace(workspace, "get", "/api/products/mine", removedStaff.id);

    expect(response.status).toBe(FORBIDDEN_STATUS);
  });

  it("refuses a member of another brand's workspace", async () => {
    const workspace = await setUpBrandWorkspace();
    const otherWorkspace = await setUpBrandWorkspace();
    const otherStaff = await addStaffMember(otherWorkspace, Object.values(BrandPermission));

    const response = await inWorkspace(workspace, "get", "/api/products/mine", otherStaff.id);

    expect(response.status).toBe(FORBIDDEN_STATUS);
  });

  it("refuses a workspace that is not linked to a brand", async () => {
    const { organization } = await seedOrganization();
    const shopper = await createBuyer();

    const response = await request(testApp)
      .get("/api/products/mine")
      .set("Host", `${organization.subdomain}.localhost`)
      .set("Authorization", bearerFor(shopper.id, UserRole.CUSTOMER));

    expect(response.status).toBe(FORBIDDEN_STATUS);
  });

  it("keeps owner-only areas closed to staff even with every permission", async () => {
    const workspace = await setUpBrandWorkspace();
    const staff = await addStaffMember(workspace, Object.values(BrandPermission));

    const profileEdit = await inWorkspace(workspace, "patch", "/api/brands/me", staff.id).send({
      contactName: "Someone Else",
    });
    const bankAccounts = await inWorkspace(workspace, "get", "/api/brand-bank-accounts", staff.id);

    expect(profileEdit.status).toBe(FORBIDDEN_STATUS);
    expect(bankAccounts.status).toBeGreaterThanOrEqual(FORBIDDEN_STATUS);
    expect(bankAccounts.body.success).toBe(false);
  });

  it("returns only the basic brand fields from the brand record", async () => {
    const workspace = await setUpBrandWorkspace();
    const staff = await addStaffMember(workspace, [BrandPermission.OVERVIEW_VIEW]);

    const asStaff = await inWorkspace(workspace, "get", "/api/brands/me", staff.id);
    const asOwner = await inWorkspace(
      workspace,
      "get",
      "/api/brands/me",
      workspace.owner.id,
      UserRole.BRAND_OWNER,
    );

    expect(asStaff.status).toBe(OK_STATUS);
    expect(Object.keys(asStaff.body.data).sort()).toEqual(WORKSPACE_BRAND_FIELDS);
    expect(Object.keys(asOwner.body.data).sort()).toEqual(WORKSPACE_BRAND_FIELDS);
  });
});

describe("working on yourself through the brand", () => {
  const setUpOrderBoughtByStaff = async () => {
    const order = await createRefundableOrder({
      paymentMethod: PaymentMethod.ESEWA,
      paymentStatus: PaymentStatus.PAID,
      lines: [{ unitPrice: PRODUCT_PRICE, qty: 1 }],
    });
    const [line] = order.items;
    if (!line) throw new Error("The order fixture has no line.");
    const workspace = await setUpBrandWorkspace(line.group.brandId);
    const staff = await addStaffMember(workspace, Object.values(BrandPermission));
    await prisma.order.update({ where: { id: order.order.id }, data: { userId: staff.id } });
    return { workspace, staff, group: line.group, item: line.item };
  };

  it("refuses to advance a shipment on an order the staff member bought", async () => {
    const { workspace, staff, group } = await setUpOrderBoughtByStaff();

    const response = await inWorkspace(
      workspace,
      "patch",
      `/api/orders/brand/fulfilment-groups/${group.id}`,
      staff.id,
    ).send({ status: FulfilmentStatus.PACKED });

    expect(response.status).toBe(FORBIDDEN_STATUS);
    expect(response.body.code).toBe(SELF_DEALING_CODE);
    const [entry] = await deniedEntriesFor(workspace.brand.id, staff.id);
    expect(entry?.attemptedPermission).toBe(SELF_DEALING_ATTEMPT);
  });

  it("refuses to report items unavailable on an order the staff member bought", async () => {
    const { workspace, staff, group, item } = await setUpOrderBoughtByStaff();

    const response = await inWorkspace(
      workspace,
      "post",
      `/api/orders/brand/fulfilment-groups/${group.id}/unavailable-items`,
      staff.id,
    ).send({ lines: [{ orderItemId: item.id, qty: 1 }], reason: "Out of stock at the studio" });

    expect(response.status).toBe(FORBIDDEN_STATUS);
    expect(response.body.code).toBe(SELF_DEALING_CODE);
  });

  it("refuses to approve a creator tag the staff member made", async () => {
    const workspace = await setUpBrandWorkspace();
    const staff = await addStaffMember(workspace, [BrandPermission.TAG_REVIEWS_MANAGE]);
    await prisma.user.update({
      where: { id: staff.id },
      data: { isCreator: true, creatorStatus: CreatorStatus.APPROVED, phone: uniquePhone() },
    });
    const product = await createApprovedProduct(workspace.brand.id);
    const look = await prisma.creatorLook.create({
      data: {
        creatorId: staff.id,
        imageUrl: `https://cdn.outfiqe.test/${randomUUID()}.jpg`,
        caption: "look",
        taggedProducts: { create: { productId: product.id, sizeWorn: "M" } },
      },
      include: { taggedProducts: true },
    });
    const [tag] = look.taggedProducts;
    if (!tag) throw new Error("The tag fixture was not created.");

    const response = await inWorkspace(
      workspace,
      "post",
      `/api/tag-reviews/${tag.id}/approve`,
      staff.id,
    ).send({});

    expect(response.status).toBe(FORBIDDEN_STATUS);
    expect(response.body.code).toBe(SELF_DEALING_CODE);
  });
});

describe("brand staff price changes the owner is told about", () => {
  const STEEP_DROP_PRICE = 900;
  const MILD_DROP_PRICE = 1_200;
  const STEEP_DISCOUNT_BASIS_POINTS = 4_000;
  const STEEP_DISCOUNT_PRICE = 900;
  const priceDropEvent = (
    brandId: string,
    productId: string,
    actorUserId: string,
    priceAfter: number,
  ) => [
    "brand.staff.price.dropped",
    {
      brandId,
      productId,
      productName: "Workspace Kurta",
      actorUserId,
      priceBefore: PRODUCT_PRICE,
      priceAfter,
    },
  ];

  it("announces a staff price cut of more than 30%", async () => {
    const workspace = await setUpBrandWorkspace();
    const staff = await addStaffMember(workspace, [
      BrandPermission.PRODUCTS_VIEW,
      BrandPermission.PRODUCTS_EDIT,
      BrandPermission.PRICES_MANAGE,
    ]);
    const product = await createApprovedProduct(workspace.brand.id);

    const response = await inWorkspace(
      workspace,
      "patch",
      `/api/products/${product.id}`,
      staff.id,
    ).send({ price: STEEP_DROP_PRICE });

    expect(response.status).toBe(OK_STATUS);
    expect(eventBus.publish).toHaveBeenCalledWith(
      ...priceDropEvent(workspace.brand.id, product.id, staff.id, STEEP_DROP_PRICE),
    );
  });

  it("stays quiet for a staff price cut of 30% or less", async () => {
    const workspace = await setUpBrandWorkspace();
    const staff = await addStaffMember(workspace, [
      BrandPermission.PRODUCTS_VIEW,
      BrandPermission.PRODUCTS_EDIT,
      BrandPermission.PRICES_MANAGE,
    ]);
    const product = await createApprovedProduct(workspace.brand.id);

    await inWorkspace(workspace, "patch", `/api/products/${product.id}`, staff.id).send({
      price: MILD_DROP_PRICE,
    });

    expect(eventBus.publish).not.toHaveBeenCalledWith(
      "brand.staff.price.dropped",
      expect.anything(),
    );
  });

  it("announces a staff discount that takes the shopper price more than 30% below the list price", async () => {
    const workspace = await setUpBrandWorkspace();
    const staff = await addStaffMember(workspace, [BrandPermission.PRICES_MANAGE]);
    const product = await createApprovedProduct(workspace.brand.id);

    await productDiscountService.setDiscount(
      {
        userId: staff.id,
        ipAddress: null,
        workspace: { organizationId: workspace.organization.id },
      },
      product.id,
      {
        discountType: DiscountType.PERCENT,
        percentBasisPoints: STEEP_DISCOUNT_BASIS_POINTS,
        startsAt: new Date(),
      },
    );

    expect(eventBus.publish).toHaveBeenCalledWith(
      ...priceDropEvent(workspace.brand.id, product.id, staff.id, STEEP_DISCOUNT_PRICE),
    );
  });
});

describe("changing a product's type", () => {
  const CURRENT_TYPE_SLUG = "tops";
  const NEXT_TYPE_SLUG = "bottoms";
  const NEW_SIZE_STOCK = 7;

  const setUpTypeChange = async (brandId: string) => {
    const product = await createApprovedProduct(brandId);
    await ensureProductType(NEXT_TYPE_SLUG);
    const { sizeStandardId, standardLabelId } = await createSizeStandard(brandId);
    return {
      product,
      typeChange: {
        type: NEXT_TYPE_SLUG,
        sizeStandardId,
        sizes: [{ standardLabelId, stock: NEW_SIZE_STOCK }],
      },
    };
  };

  const findSavedProduct = (productId: string) =>
    prisma.product.findUniqueOrThrow({
      where: { id: productId },
      select: { productType: { select: { slug: true } }, sizes: { select: { stock: true } } },
    });

  it("refuses a staff member who may edit products but not manage stock", async () => {
    const workspace = await setUpBrandWorkspace();
    const staff = await addStaffMember(workspace, [BrandPermission.PRODUCTS_EDIT]);
    const { product, typeChange } = await setUpTypeChange(workspace.brand.id);

    const response = await inWorkspace(
      workspace,
      "patch",
      `/api/products/${product.id}`,
      staff.id,
    ).send({ ...typeChange, name: "Renamed Kurta" });

    expect(response.status).toBe(FORBIDDEN_STATUS);
    expect(response.body.code).toBe(PERMISSION_DENIED_CODE);
    const saved = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(saved.name).toBe("Workspace Kurta");
    expect(await findSavedProduct(product.id)).toEqual({
      productType: { slug: CURRENT_TYPE_SLUG },
      sizes: [],
    });
  });

  it("still lets that staff member save an edit that repeats the current type", async () => {
    const workspace = await setUpBrandWorkspace();
    const staff = await addStaffMember(workspace, [BrandPermission.PRODUCTS_EDIT]);
    const product = await createApprovedProduct(workspace.brand.id);

    const response = await inWorkspace(
      workspace,
      "patch",
      `/api/products/${product.id}`,
      staff.id,
    ).send({ type: CURRENT_TYPE_SLUG, name: "Renamed Kurta" });

    expect(response.status).toBe(OK_STATUS);
  });

  it("allows a staff member who may edit products and manage stock", async () => {
    const workspace = await setUpBrandWorkspace();
    const staff = await addStaffMember(workspace, [
      BrandPermission.PRODUCTS_EDIT,
      BrandPermission.STOCK_MANAGE,
    ]);
    const { product, typeChange } = await setUpTypeChange(workspace.brand.id);

    const response = await inWorkspace(
      workspace,
      "patch",
      `/api/products/${product.id}`,
      staff.id,
    ).send(typeChange);

    expect(response.status).toBe(OK_STATUS);
    expect(await findSavedProduct(product.id)).toEqual({
      productType: { slug: NEXT_TYPE_SLUG },
      sizes: [{ stock: NEW_SIZE_STOCK }],
    });
  });

  it("allows the brand owner", async () => {
    const workspace = await setUpBrandWorkspace();
    const { product, typeChange } = await setUpTypeChange(workspace.brand.id);

    const response = await inWorkspace(
      workspace,
      "patch",
      `/api/products/${product.id}`,
      workspace.owner.id,
      UserRole.BRAND_OWNER,
    ).send(typeChange);

    expect(response.status).toBe(OK_STATUS);
    expect(await findSavedProduct(product.id)).toMatchObject({
      productType: { slug: NEXT_TYPE_SLUG },
    });
  });
});
