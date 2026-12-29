import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { UserRole, WithdrawOwnerType, WithdrawRequestStatus } from "#generated/prisma/enums.js";
import { redis } from "#redis/redis.client.js";
import {
  createAdminSessionWithPlatformPermissions,
  createRoleLimitedStaffSession,
} from "#test/integration/auth-helpers.js";
import { createBrand } from "#test/integration/crm-access-fixtures.js";
import { UNRELATED_PLATFORM_PERMISSION_KEY } from "#test/integration/crm-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import {
  createOpenPolicy,
  createUser,
  createVerifiedBankAccount,
  createVerifiedBrandBankAccount,
} from "#test/integration/withdraw-fixtures.js";

const REQUESTS_PATH = "/api/withdraw/admin/requests";
const COUNTS_PATH = `${REQUESTS_PATH}/counts`;
const REQUEST_AMOUNT = 1000;

const createCreatorRequest = async (creatorName: string, status: WithdrawRequestStatus) => {
  const creator = await createUser(UserRole.CUSTOMER, creatorName);
  const bankAccount = await createVerifiedBankAccount(creator.id);
  const policy = await createOpenPolicy(WithdrawOwnerType.CREATOR);
  await prisma.withdrawRequest.create({
    data: {
      ownerType: WithdrawOwnerType.CREATOR,
      creatorId: creator.id,
      requestedById: creator.id,
      bankAccountId: bankAccount.id,
      policyId: policy.id,
      amount: REQUEST_AMOUNT,
      status,
    },
  });
};

const createBrandRequest = async (brandName: string, status: WithdrawRequestStatus) => {
  const brand = await createBrand(brandName);
  const owner = await createUser(UserRole.BRAND_OWNER, "Brand Requester");
  const bankAccount = await createVerifiedBrandBankAccount(brand.id);
  const policy = await createOpenPolicy(WithdrawOwnerType.BUSINESS);
  await prisma.withdrawRequest.create({
    data: {
      ownerType: WithdrawOwnerType.BUSINESS,
      brandId: brand.id,
      requestedById: owner.id,
      brandBankAccountId: bankAccount.id,
      policyId: policy.id,
      amount: REQUEST_AMOUNT,
      status,
    },
  });
};

const seedRequests = async () => {
  await createCreatorRequest("Sunita Thapa", WithdrawRequestStatus.PENDING);
  await createCreatorRequest("Ramesh Gurung", WithdrawRequestStatus.PENDING);
  await createBrandRequest("Thapa Threads", WithdrawRequestStatus.APPROVED);
};

const createReader = () => createAdminSessionWithPlatformPermissions("platform:withdraw:read");

const getAs = (authHeader: string, path: string, query: Record<string, string> = {}) =>
  request(testApp).get(path).query(query).set("Authorization", authHeader);

beforeEach(async () => {
  await redis.flushdb();
});

describe("admin withdraw request search and counts", () => {
  it("searches by creator or brand name together with the status filter", async () => {
    await seedRequests();
    const { authHeader } = await createReader();

    const everyStatus = await getAs(authHeader, REQUESTS_PATH, { q: " thapa " });
    const pending = await getAs(authHeader, REQUESTS_PATH, { q: "thapa", status: "PENDING" });

    const toOwnerNames = (items: { ownerName: string }[]) =>
      items.map(({ ownerName }) => ownerName).sort();
    expect(toOwnerNames(everyStatus.body.data.items)).toEqual(["Sunita Thapa", "Thapa Threads"]);
    expect(toOwnerNames(pending.body.data.items)).toEqual(["Sunita Thapa"]);
  });

  it("does not search bank account numbers", async () => {
    await seedRequests();
    const { authHeader } = await createReader();

    const response = await getAs(authHeader, REQUESTS_PATH, { q: "1234" });

    expect(response.body.data.items).toEqual([]);
  });

  it("counts every status for the search text", async () => {
    await seedRequests();
    const { authHeader } = await createReader();

    const unfiltered = await getAs(authHeader, COUNTS_PATH);
    const searched = await getAs(authHeader, COUNTS_PATH, { q: "thapa" });

    expect(unfiltered.body.data).toEqual({
      PENDING: 2,
      UNDER_REVIEW: 0,
      APPROVED: 1,
      PAID: 0,
      REJECTED: 0,
    });
    expect(searched.body.data).toMatchObject({ PENDING: 1, APPROVED: 1 });
  });

  it("refuses counts to staff who cannot read withdraw requests", async () => {
    const { authHeader } = await createRoleLimitedStaffSession(UNRELATED_PLATFORM_PERMISSION_KEY);

    const response = await getAs(authHeader, COUNTS_PATH);

    expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
  });
});
