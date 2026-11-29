import { randomUUID } from "node:crypto";

import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { UserRole } from "#generated/prisma/enums.js";
import { generateTokenpair } from "#lib/generate-token-pair.utils.js";
import { redis } from "#redis/redis.client.js";
import { findSeededDistrict, findSeededMunicipality } from "#test/integration/location-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

import { addressRepository } from "./address.repository.js";
import { MAX_SAVED_ADDRESSES_PER_USER } from "./address.service.js";

const VALIDATION_ERROR_STATUS = HTTP_STATUS.UNPROCESSABLE_ENTITY;

const KATHMANDU_LABEL = "Kathmandu, Kathmandu";
const LALITPUR_LABEL = "Lalitpur, Lalitpur";
const POKHARA_LABEL = "Pokhara, Kaski";
const UNKNOWN_LOCATION_ID = "00000000-0000-4000-8000-000000000009";

let kathmanduLocationId = "";
let lalitpurLocationId = "";
let pokharaLocationId = "";

beforeEach(async () => {
  await redis.flushdb();
  kathmanduLocationId = (await findSeededMunicipality("Kathmandu", "Kathmandu")).id;
  lalitpurLocationId = (await findSeededMunicipality("Lalitpur", "Lalitpur")).id;
  pokharaLocationId = (await findSeededMunicipality("Pokhara", "Kaski")).id;
});

afterEach(() => {
  vi.restoreAllMocks();
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const authHeaderFor = (userId: string) => {
  const { accessToken } = generateTokenpair({ sub: userId, role: UserRole.CUSTOMER });
  return `Bearer ${accessToken}`;
};

const createUser = async (role: UserRole = UserRole.CUSTOMER) => {
  const suffix = randomUUID().slice(0, 8);
  return prisma.user.create({
    data: {
      email: `address-tester-${suffix}@outfiqe.test`,
      name: "Sabin Shrestha",
      handle: `address-tester-${suffix}`,
      passwordHash: "not-used-in-tests",
      role,
    },
  });
};

const authHeaderForRole = (userId: string, role: UserRole) => {
  const { accessToken } = generateTokenpair({ sub: userId, role });
  return `Bearer ${accessToken}`;
};

const validBody = (overrides: Record<string, unknown> = {}) => ({
  label: "Home",
  fullName: "Sabin Shrestha",
  phone: "9812345678",
  address: "Baluwatar, Ward 4",
  locationId: kathmanduLocationId,
  landmark: "Near the chowk",
  ...overrides,
});

const postAddress = (userId: string, overrides: Record<string, unknown> = {}) =>
  request(testApp)
    .post("/api/addresses")
    .set("Authorization", authHeaderFor(userId))
    .send(validBody(overrides));

describe("GET /api/addresses", () => {
  it("401s without a token", async () => {
    const response = await request(testApp).get("/api/addresses");
    expect(response.status).toBe(HTTP_STATUS.UNAUTHORIZED);
  });

  it("403s a brand-owner account — saved addresses are for shoppers only", async () => {
    const brandOwner = await createUser(UserRole.BRAND_OWNER);

    const listResponse = await request(testApp)
      .get("/api/addresses")
      .set("Authorization", authHeaderForRole(brandOwner.id, UserRole.BRAND_OWNER));
    expect(listResponse.status).toBe(HTTP_STATUS.FORBIDDEN);

    const createResponse = await request(testApp)
      .post("/api/addresses")
      .set("Authorization", authHeaderForRole(brandOwner.id, UserRole.BRAND_OWNER))
      .send(validBody());
    expect(createResponse.status).toBe(HTTP_STATUS.FORBIDDEN);
  });

  it("lists only the caller's addresses, default first", async () => {
    const owner = await createUser();
    const other = await createUser();

    await postAddress(owner.id, { label: "Home" });
    await postAddress(owner.id, { label: "Office" });
    await postAddress(other.id, { label: "Someone else" });

    const response = await request(testApp)
      .get("/api/addresses")
      .set("Authorization", authHeaderFor(owner.id));

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data).toHaveLength(2);
    expect(response.body.data[0].isDefault).toBe(true);
    expect(response.body.data.map((address: { label: string }) => address.label).sort()).toEqual([
      "Home",
      "Office",
    ]);
  });

  it("breaks an updatedAt tie deterministically by id, newest id first", async () => {
    const owner = await createUser();

    await postAddress(owner.id, { label: "Original default" });
    const candidateA = await postAddress(owner.id, { label: "Candidate A" });
    const candidateB = await postAddress(owner.id, { label: "Candidate B" });

    const tiedTimestamp = new Date("2026-01-01T00:00:00.000Z");
    await prisma.$executeRaw`UPDATE saved_addresses SET updated_at = ${tiedTimestamp} WHERE id = ${candidateA.body.data.id}`;
    await prisma.$executeRaw`UPDATE saved_addresses SET updated_at = ${tiedTimestamp} WHERE id = ${candidateB.body.data.id}`;

    const response = await request(testApp)
      .get("/api/addresses")
      .set("Authorization", authHeaderFor(owner.id));

    const nonDefaultIds = response.body.data
      .filter((address: { isDefault: boolean }) => !address.isDefault)
      .map((address: { id: string }) => address.id);
    const expectedOrder = [candidateA.body.data.id, candidateB.body.data.id].sort().reverse();

    expect(nonDefaultIds).toEqual(expectedOrder);
  });
});

describe("POST /api/addresses", () => {
  it("persists the address and makes the first one default", async () => {
    const owner = await createUser();

    const response = await postAddress(owner.id);

    expect(response.status).toBe(HTTP_STATUS.CREATED);
    expect(response.body.data.isDefault).toBe(true);
    expect(response.body.data).toMatchObject({
      city: KATHMANDU_LABEL,
      locationId: kathmanduLocationId,
    });

    const stored = await prisma.savedAddress.findMany({ where: { userId: owner.id } });
    expect(stored).toHaveLength(1);
    expect(stored[0]?.isDefault).toBe(true);
  });

  it("moves the default when a later address is created with isDefault", async () => {
    const owner = await createUser();

    const first = await postAddress(owner.id);
    const second = await postAddress(owner.id, { isDefault: true });

    const stored = await prisma.savedAddress.findMany({ where: { userId: owner.id } });
    const byId = new Map(stored.map((address) => [address.id, address.isDefault]));
    expect(byId.get(first.body.data.id)).toBe(false);
    expect(byId.get(second.body.data.id)).toBe(true);
    expect(stored.filter((address) => address.isDefault)).toHaveLength(1);
  });

  it("rejects an invalid phone", async () => {
    const owner = await createUser();
    const response = await postAddress(owner.id, { phone: "" });
    expect(response.status).toBe(VALIDATION_ERROR_STATUS);
  });

  it("enforces the per-user cap", async () => {
    const owner = await createUser();
    const authHeader = authHeaderFor(owner.id);

    for (let index = 0; index < MAX_SAVED_ADDRESSES_PER_USER; index += 1) {
      const created = await request(testApp)
        .post("/api/addresses")
        .set("Authorization", authHeader)
        .send(validBody({ label: `Address ${index}` }));
      expect(created.status).toBe(HTTP_STATUS.CREATED);
    }

    const overflow = await request(testApp)
      .post("/api/addresses")
      .set("Authorization", authHeader)
      .send(validBody({ label: "One too many" }));

    expect(overflow.status).toBe(HTTP_STATUS.CONFLICT);
    expect(overflow.body.code).toBe("ADDRESS_LIMIT_REACHED");
  });

  it("rate limits repeated writes", async () => {
    const owner = await createUser();
    const authHeader = authHeaderFor(owner.id);

    let sawRateLimit = false;
    for (let index = 0; index < 40; index += 1) {
      const response = await request(testApp)
        .patch(`/api/addresses/${randomUUID()}`)
        .set("Authorization", authHeader)
        .send({ label: `attempt ${index}` });
      if (response.status === HTTP_STATUS.TOO_MANY_REQUESTS) {
        sawRateLimit = true;
        break;
      }
    }
    expect(sawRateLimit).toBe(true);
  });
});

describe("PATCH /api/addresses/:id", () => {
  it("updates the caller's own address", async () => {
    const owner = await createUser();
    const created = await postAddress(owner.id);

    const response = await request(testApp)
      .patch(`/api/addresses/${created.body.data.id}`)
      .set("Authorization", authHeaderFor(owner.id))
      .send({ landmark: "Opposite the temple", label: "" });

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data.landmark).toBe("Opposite the temple");
    expect(response.body.data.label).toBeNull();
  });

  it("updates every field and can promote the address to default", async () => {
    const owner = await createUser();
    const first = await postAddress(owner.id);
    const second = await postAddress(owner.id);

    const response = await request(testApp)
      .patch(`/api/addresses/${second.body.data.id}`)
      .set("Authorization", authHeaderFor(owner.id))
      .send({
        label: "Office",
        fullName: "Hari Prasad",
        phone: "9800000001",
        address: "Sanepa, Ward 2",
        locationId: lalitpurLocationId,
        landmark: "Behind the school",
        isDefault: true,
      });

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.body.data).toMatchObject({
      label: "Office",
      fullName: "Hari Prasad",
      city: LALITPUR_LABEL,
      locationId: lalitpurLocationId,
      isDefault: true,
    });

    const stored = await prisma.savedAddress.findMany({ where: { userId: owner.id } });
    const byId = new Map(stored.map((address) => [address.id, address.isDefault]));
    expect(byId.get(first.body.data.id)).toBe(false);
    expect(byId.get(second.body.data.id)).toBe(true);
  });

  it("rejects an update with no fields", async () => {
    const owner = await createUser();
    const created = await postAddress(owner.id);

    const response = await request(testApp)
      .patch(`/api/addresses/${created.body.data.id}`)
      .set("Authorization", authHeaderFor(owner.id))
      .send({});

    expect(response.status).toBe(VALIDATION_ERROR_STATUS);
  });

  it("404s updating another user's address", async () => {
    const owner = await createUser();
    const other = await createUser();
    const created = await postAddress(owner.id);

    const response = await request(testApp)
      .patch(`/api/addresses/${created.body.data.id}`)
      .set("Authorization", authHeaderFor(other.id))
      .send({ locationId: pokharaLocationId });

    expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
  });
});

describe("saved address delivery location", () => {
  it("rejects creating an address at a place that isn't a municipality or area", async () => {
    const owner = await createUser();
    const district = await findSeededDistrict("Kathmandu");

    const response = await postAddress(owner.id, { locationId: district.id });

    expect(response.status).toBe(VALIDATION_ERROR_STATUS);
    expect(response.body.code).toBe("LOCATION_NOT_SELECTABLE");
    expect(await prisma.savedAddress.count({ where: { userId: owner.id } })).toBe(0);
  });

  it("rejects creating an address at a place that doesn't exist", async () => {
    const owner = await createUser();

    const response = await postAddress(owner.id, { locationId: UNKNOWN_LOCATION_ID });

    expect(response.status).toBe(VALIDATION_ERROR_STATUS);
    expect(response.body.code).toBe("LOCATION_NOT_SELECTABLE");
  });

  it("rejects an address without a location", async () => {
    const owner = await createUser();

    const response = await postAddress(owner.id, { locationId: undefined });

    expect(response.status).toBe(VALIDATION_ERROR_STATUS);
    expect(response.body.details).toEqual([expect.objectContaining({ path: ["locationId"] })]);
  });

  it("stores the location and its label as the city", async () => {
    const owner = await createUser();

    const response = await postAddress(owner.id, { locationId: pokharaLocationId });

    const stored = await prisma.savedAddress.findUniqueOrThrow({
      where: { id: response.body.data.id },
    });
    expect(stored).toMatchObject({ locationId: pokharaLocationId, city: POKHARA_LABEL });
  });

  it("rejects moving an address to a place that isn't selectable", async () => {
    const owner = await createUser();
    const created = await postAddress(owner.id);
    const district = await findSeededDistrict("Kathmandu");

    const response = await request(testApp)
      .patch(`/api/addresses/${created.body.data.id}`)
      .set("Authorization", authHeaderFor(owner.id))
      .send({ locationId: district.id });

    expect(response.status).toBe(VALIDATION_ERROR_STATUS);
    const stored = await prisma.savedAddress.findUniqueOrThrow({
      where: { id: created.body.data.id },
    });
    expect(stored).toMatchObject({ city: KATHMANDU_LABEL, locationId: kathmanduLocationId });
  });

  it("still lets an address change other fields without re-checking its location", async () => {
    const owner = await createUser();
    const created = await postAddress(owner.id);

    const response = await request(testApp)
      .patch(`/api/addresses/${created.body.data.id}`)
      .set("Authorization", authHeaderFor(owner.id))
      .send({ label: "Parents" });

    expect(response.status).toBe(HTTP_STATUS.OK);
  });
});

describe("PATCH /api/addresses/:id/default", () => {
  it("keeps exactly one default", async () => {
    const owner = await createUser();
    const first = await postAddress(owner.id);
    const second = await postAddress(owner.id);

    await request(testApp)
      .patch(`/api/addresses/${second.body.data.id}/default`)
      .set("Authorization", authHeaderFor(owner.id));

    const stored = await prisma.savedAddress.findMany({ where: { userId: owner.id } });
    const byId = new Map(stored.map((address) => [address.id, address.isDefault]));
    expect(byId.get(first.body.data.id)).toBe(false);
    expect(byId.get(second.body.data.id)).toBe(true);
  });

  it("404s for an address the caller doesn't own", async () => {
    const owner = await createUser();
    const other = await createUser();
    const created = await postAddress(owner.id);

    const response = await request(testApp)
      .patch(`/api/addresses/${created.body.data.id}/default`)
      .set("Authorization", authHeaderFor(other.id));

    expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
  });

  it("never leaves two addresses marked default when two set-default requests race", async () => {
    const owner = await createUser();
    const authHeader = authHeaderFor(owner.id);

    await postAddress(owner.id, { label: "Original default" });
    const candidateA = await postAddress(owner.id, { label: "Candidate A" });
    const candidateB = await postAddress(owner.id, { label: "Candidate B" });

    const setDefaultImmediately = (id: string) =>
      new Promise<request.Response>((resolve, reject) => {
        request(testApp)
          .patch(`/api/addresses/${id}/default`)
          .set("Authorization", authHeader)
          .end((error, response) => (error ? reject(error) : resolve(response)));
      });

    let releaseFirstClear: () => void = () => {};
    const firstClearGate = new Promise<void>((resolve) => {
      releaseFirstClear = resolve;
    });
    const originalClearDefault = addressRepository.clearDefault.bind(addressRepository);
    let hasHeldFirstCall = false;
    vi.spyOn(addressRepository, "clearDefault").mockImplementation(async (userId, client) => {
      await originalClearDefault(userId, client);
      if (!hasHeldFirstCall) {
        hasHeldFirstCall = true;
        await firstClearGate;
      }
    });

    const firstRequest = setDefaultImmediately(candidateA.body.data.id);
    await sleep(200);

    const secondRequest = setDefaultImmediately(candidateB.body.data.id);
    await sleep(200);

    releaseFirstClear();

    const [firstResponse, secondResponse] = await Promise.all([firstRequest, secondRequest]);

    expect(firstResponse.status).toBe(HTTP_STATUS.OK);
    expect(secondResponse.status).toBe(HTTP_STATUS.OK);

    const stored = await prisma.savedAddress.findMany({ where: { userId: owner.id } });
    expect(stored.filter((address) => address.isDefault)).toHaveLength(1);
  });
});

describe("DELETE /api/addresses/:id", () => {
  it("promotes the most recent remaining address when the default is deleted", async () => {
    const owner = await createUser();
    const authHeader = authHeaderFor(owner.id);

    const first = await postAddress(owner.id);
    const second = await postAddress(owner.id);

    await request(testApp)
      .delete(`/api/addresses/${first.body.data.id}`)
      .set("Authorization", authHeader);

    const stored = await prisma.savedAddress.findMany({ where: { userId: owner.id } });
    expect(stored).toHaveLength(1);
    expect(stored[0]?.id).toBe(second.body.data.id);
    expect(stored[0]?.isDefault).toBe(true);
  });

  it("breaks an updatedAt tie deterministically by id when promoting a new default", async () => {
    const owner = await createUser();
    const authHeader = authHeaderFor(owner.id);

    const original = await postAddress(owner.id, { label: "Original default" });
    const candidateA = await postAddress(owner.id, { label: "Candidate A" });
    const candidateB = await postAddress(owner.id, { label: "Candidate B" });

    const tiedTimestamp = new Date("2026-01-01T00:00:00.000Z");
    await prisma.$executeRaw`UPDATE saved_addresses SET updated_at = ${tiedTimestamp} WHERE id = ${candidateA.body.data.id}`;
    await prisma.$executeRaw`UPDATE saved_addresses SET updated_at = ${tiedTimestamp} WHERE id = ${candidateB.body.data.id}`;

    await request(testApp)
      .delete(`/api/addresses/${original.body.data.id}`)
      .set("Authorization", authHeader);

    const stored = await prisma.savedAddress.findMany({ where: { userId: owner.id } });
    const promoted = stored.find((address) => address.isDefault);
    const [expectedPromotedId] = [candidateA.body.data.id, candidateB.body.data.id]
      .sort()
      .reverse();

    expect(promoted?.id).toBe(expectedPromotedId);
  });

  it("leaves the book empty without error when the last address is deleted", async () => {
    const owner = await createUser();
    const authHeader = authHeaderFor(owner.id);
    const created = await postAddress(owner.id);

    const response = await request(testApp)
      .delete(`/api/addresses/${created.body.data.id}`)
      .set("Authorization", authHeader);

    expect(response.status).toBe(HTTP_STATUS.OK);
    const stored = await prisma.savedAddress.findMany({ where: { userId: owner.id } });
    expect(stored).toHaveLength(0);
  });

  it("404s deleting another user's address", async () => {
    const owner = await createUser();
    const other = await createUser();
    const created = await postAddress(owner.id);

    const response = await request(testApp)
      .delete(`/api/addresses/${created.body.data.id}`)
      .set("Authorization", authHeaderFor(other.id));

    expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
  });
});
