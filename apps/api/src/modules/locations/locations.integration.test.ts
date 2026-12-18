import request from "supertest";
import { describe, expect, it } from "vitest";

import { prisma } from "#db/prisma.js";
import { LocationLevel } from "#generated/prisma/enums.js";
import {
  createAdminSessionWithPlatformPermissions,
  createRoleLimitedStaffSession,
} from "#test/integration/auth-helpers.js";
import {
  createArea,
  findSeededDistrict,
  findSeededMunicipality,
  setLocationDeliveryEnabled,
} from "#test/integration/location-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

import { locationService } from "./location.service.js";

const SEEDED_PROVINCE_COUNT = 7;
const SEEDED_DISTRICT_COUNT = 77;
const SEEDED_MUNICIPALITY_COUNT = 753;
const UNKNOWN_LOCATION_ID = "6f1b1c0e-3c53-4d7e-9a25-0d4b5d2f9a11";

const searchLabels = async (query: string) => {
  const response = await request(testApp).get("/api/locations/search").query({ q: query });
  expect(response.status).toBe(200);
  const locations: { label: string }[] = response.body.data.locations;
  return locations.map(({ label }) => label);
};

describe("seeded Nepal locations", () => {
  it("holds every province, district and municipality", async () => {
    const [provinces, districts, municipalities] = await Promise.all(
      [LocationLevel.PROVINCE, LocationLevel.DISTRICT, LocationLevel.MUNICIPALITY].map((level) =>
        prisma.location.count({ where: { level } }),
      ),
    );

    expect(provinces).toBe(SEEDED_PROVINCE_COUNT);
    expect(districts).toBe(SEEDED_DISTRICT_COUNT);
    expect(municipalities).toBe(SEEDED_MUNICIPALITY_COUNT);
  });
});

describe("GET /api/locations/search", () => {
  it("finds both Godawari municipalities with their district in the label", async () => {
    const labels = await searchLabels("godawari");

    expect(labels).toEqual(expect.arrayContaining(["Godawari, Lalitpur", "Godawari, Kailali"]));
  });

  it("returns the path from province down to the district", async () => {
    const godawari = await findSeededMunicipality("Godawari", "Lalitpur");

    const response = await request(testApp).get("/api/locations/search").query({ q: "godawari" });
    const match = response.body.data.locations.find(({ id }: { id: string }) => id === godawari.id);

    expect(match).toMatchObject({
      level: LocationLevel.MUNICIPALITY,
      name: "Godawari Municipality",
      shortName: "Godawari",
    });
    expect(match.path.map(({ level }: { level: string }) => level)).toEqual([
      LocationLevel.PROVINCE,
      LocationLevel.DISTRICT,
    ]);
    expect(match.path[1].shortName).toBe("Lalitpur");
  });

  it("lists prefix matches before other matches", async () => {
    const labels = await searchLabels("pur");
    const labelsStartingWithQuery = labels.filter((label) => label.toLowerCase().startsWith("pur"));

    expect(labelsStartingWithQuery.length).toBeGreaterThan(0);
    expect(labels.slice(0, labelsStartingWithQuery.length)).toEqual(labelsStartingWithQuery);
  });

  it("includes staff-added areas and hides deactivated ones", async () => {
    const godawari = await findSeededMunicipality("Godawari", "Lalitpur");
    const area = await createArea(godawari.id, "Zzyzx Tole");

    expect(await searchLabels("zzyzx")).toEqual(["Zzyzx Tole, Lalitpur"]);

    await prisma.location.update({ where: { id: area.id }, data: { isActive: false } });
    expect(await searchLabels("zzyzx")).toEqual([]);
  });

  it("rejects a one-character query", async () => {
    const response = await request(testApp).get("/api/locations/search").query({ q: "g" });

    expect(response.status).toBe(422);
  });

  it("honours the limit", async () => {
    const response = await request(testApp)
      .get("/api/locations/search")
      .query({ q: "pur", limit: 3 });

    expect(response.body.data.locations).toHaveLength(3);
  });
});

describe("GET /api/locations", () => {
  it("lists provinces when no parent is given", async () => {
    const response = await request(testApp).get("/api/locations");

    expect(response.status).toBe(200);
    expect(response.body.data.locations).toHaveLength(SEEDED_PROVINCE_COUNT);
    expect(response.body.data.locations[0]).toMatchObject({
      level: LocationLevel.PROVINCE,
      hasChildren: true,
    });
  });

  it("lists the municipalities of a district with whether they have areas", async () => {
    const district = await findSeededDistrict("Lalitpur");
    const godawari = await findSeededMunicipality("Godawari", "Lalitpur");
    await createArea(godawari.id, "Zzyzx Tole");

    const response = await request(testApp).get("/api/locations").query({ parentId: district.id });

    const children: { id: string; hasChildren: boolean }[] = response.body.data.locations;
    expect(children.length).toBeGreaterThan(1);
    expect(children.find(({ id }) => id === godawari.id)?.hasChildren).toBe(true);
    expect(children.filter(({ hasChildren }) => !hasChildren).length).toBeGreaterThan(0);
  });
});

describe("GET /api/locations/manage", () => {
  const listManagedChildren = async (authHeader: string, parentId: string) =>
    request(testApp)
      .get("/api/locations/manage")
      .set("Authorization", authHeader)
      .query({ parentId });

  it("lets staff see a deactivated area that the public listing hides", async () => {
    const { authHeader } =
      await createAdminSessionWithPlatformPermissions("platform:orders:manage");
    const godawari = await findSeededMunicipality("Godawari", "Lalitpur");
    const hiddenArea = await createArea(godawari.id, "Zzyzx Tole");
    await prisma.location.update({ where: { id: hiddenArea.id }, data: { isActive: false } });

    const staffResponse = await listManagedChildren(authHeader, godawari.id);
    const publicResponse = await request(testApp)
      .get("/api/locations")
      .query({ parentId: godawari.id });

    expect(staffResponse.status).toBe(200);
    expect(staffResponse.body.data.locations).toEqual([
      expect.objectContaining({ id: hiddenArea.id, isActive: false }),
    ]);
    expect(publicResponse.body.data.locations).toEqual([]);
  });

  it("marks active places as active in both listings", async () => {
    const { authHeader } =
      await createAdminSessionWithPlatformPermissions("platform:orders:manage");
    const godawari = await findSeededMunicipality("Godawari", "Lalitpur");
    const activeArea = await createArea(godawari.id, "Zzyzx Tole");

    const staffResponse = await listManagedChildren(authHeader, godawari.id);
    const publicResponse = await request(testApp)
      .get("/api/locations")
      .query({ parentId: godawari.id });

    expect(staffResponse.body.data.locations).toEqual([
      expect.objectContaining({ id: activeArea.id, isActive: true }),
    ]);
    expect(publicResponse.body.data.locations).toEqual([
      expect.objectContaining({ id: activeArea.id, isActive: true }),
    ]);
  });

  it("refuses staff without the orders-manage permission", async () => {
    const { authHeader } = await createRoleLimitedStaffSession("platform:orders:read");

    const response = await request(testApp)
      .get("/api/locations/manage")
      .set("Authorization", authHeader);

    expect(response.status).toBe(403);
  });

  it("refuses an anonymous visitor", async () => {
    const response = await request(testApp).get("/api/locations/manage");

    expect(response.status).toBe(401);
  });
});

describe("GET /api/locations/manage/search", () => {
  const searchManaged = async (authHeader: string, query: Record<string, string>) =>
    request(testApp)
      .get("/api/locations/manage/search")
      .set("Authorization", authHeader)
      .query(query);

  const labelsOf = (response: { body: { data: { locations: { label: string }[] } } }) =>
    response.body.data.locations.map(({ label }) => label);

  it("finds deactivated areas that the public search hides", async () => {
    const { authHeader } =
      await createAdminSessionWithPlatformPermissions("platform:orders:manage");
    const godawari = await findSeededMunicipality("Godawari", "Lalitpur");
    const area = await createArea(godawari.id, "Zzyzx Tole");
    await prisma.location.update({ where: { id: area.id }, data: { isActive: false } });

    const staffResponse = await searchManaged(authHeader, { q: "zzyzx" });

    expect(staffResponse.status).toBe(200);
    expect(labelsOf(staffResponse)).toEqual(["Zzyzx Tole, Lalitpur"]);
    expect(await searchLabels("zzyzx")).toEqual([]);
  });

  it("finds places whose delivery is switched off", async () => {
    const { authHeader } =
      await createAdminSessionWithPlatformPermissions("platform:orders:manage");
    const godawari = await findSeededMunicipality("Godawari", "Lalitpur");
    await setLocationDeliveryEnabled(godawari.id, false);

    const response = await searchManaged(authHeader, { q: "godawari" });

    expect(labelsOf(response)).toContain("Godawari, Lalitpur");
  });

  it("limits matches to the given province", async () => {
    const { authHeader } =
      await createAdminSessionWithPlatformPermissions("platform:orders:manage");
    const lalitpur = await findSeededDistrict("Lalitpur");
    const [bagmatiId] = lalitpur.ancestorIds;

    const response = await searchManaged(authHeader, {
      q: "godawari",
      provinceId: bagmatiId ?? "",
    });

    expect(labelsOf(response)).toEqual(["Godawari, Lalitpur"]);
  });

  it("rejects a one-character query", async () => {
    const { authHeader } =
      await createAdminSessionWithPlatformPermissions("platform:orders:manage");

    const response = await searchManaged(authHeader, { q: "g" });

    expect(response.status).toBe(422);
  });

  it("refuses staff without the orders-manage permission", async () => {
    const { authHeader } = await createRoleLimitedStaffSession("platform:orders:read");

    const response = await searchManaged(authHeader, { q: "godawari" });

    expect(response.status).toBe(403);
  });

  it("refuses an anonymous visitor", async () => {
    const response = await request(testApp)
      .get("/api/locations/manage/search")
      .query({ q: "godawari" });

    expect(response.status).toBe(401);
  });
});

describe("GET /api/locations/:locationId", () => {
  it("returns one location with its label and path", async () => {
    const godawari = await findSeededMunicipality("Godawari", "Kailali");

    const response = await request(testApp).get(`/api/locations/${godawari.id}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ id: godawari.id, label: "Godawari, Kailali" });
    expect(response.body.data.path).toHaveLength(2);
  });

  it("answers 404 for an unknown location", async () => {
    const response = await request(testApp).get(`/api/locations/${UNKNOWN_LOCATION_ID}`);

    expect(response.status).toBe(404);
    expect(response.body.code).toBe("LOCATION_NOT_FOUND");
  });
});

describe("staff-added areas", () => {
  it("lets staff add an area and refuses a duplicate name under the same parent", async () => {
    const { authHeader } =
      await createAdminSessionWithPlatformPermissions("platform:orders:manage");
    const godawari = await findSeededMunicipality("Godawari", "Lalitpur");
    const body = { parentId: godawari.id, name: "Zzyzx Tole" };

    const created = await request(testApp)
      .post("/api/locations")
      .set("Authorization", authHeader)
      .send(body);
    const duplicate = await request(testApp)
      .post("/api/locations")
      .set("Authorization", authHeader)
      .send({ ...body, name: "  zzyzx tole " });

    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      level: LocationLevel.AREA,
      label: "Zzyzx Tole, Lalitpur",
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe("LOCATION_NAME_TAKEN");
  });

  it("refuses an area directly under a district", async () => {
    const { authHeader } =
      await createAdminSessionWithPlatformPermissions("platform:orders:manage");
    const district = await findSeededDistrict("Lalitpur");

    const response = await request(testApp)
      .post("/api/locations")
      .set("Authorization", authHeader)
      .send({ parentId: district.id, name: "Zzyzx Tole" });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe("INVALID_AREA_PARENT");
  });

  it("refuses staff without the orders-manage permission", async () => {
    const { authHeader } = await createRoleLimitedStaffSession("platform:orders:read");
    const godawari = await findSeededMunicipality("Godawari", "Lalitpur");

    const response = await request(testApp)
      .post("/api/locations")
      .set("Authorization", authHeader)
      .send({ parentId: godawari.id, name: "Zzyzx Tole" });

    expect(response.status).toBe(403);
  });

  it("refuses an anonymous visitor", async () => {
    const response = await request(testApp)
      .post("/api/locations")
      .send({ parentId: UNKNOWN_LOCATION_ID, name: "Zzyzx Tole" });

    expect(response.status).toBe(401);
  });

  it("renames an area", async () => {
    const { authHeader } =
      await createAdminSessionWithPlatformPermissions("platform:orders:manage");
    const godawari = await findSeededMunicipality("Godawari", "Lalitpur");
    const area = await createArea(godawari.id, "Zzyzx Tole");

    const response = await request(testApp)
      .patch(`/api/locations/${area.id}`)
      .set("Authorization", authHeader)
      .send({ name: "Qqux Tole" });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ name: "Qqux Tole", label: "Qqux Tole, Lalitpur" });
    expect(await searchLabels("qqux")).toEqual(["Qqux Tole, Lalitpur"]);
  });

  it("will not rename a seeded location", async () => {
    const { authHeader } =
      await createAdminSessionWithPlatformPermissions("platform:orders:manage");
    const godawari = await findSeededMunicipality("Godawari", "Lalitpur");

    const response = await request(testApp)
      .patch(`/api/locations/${godawari.id}`)
      .set("Authorization", authHeader)
      .send({ name: "Renamed" });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe("SEEDED_LOCATION_READ_ONLY");
  });

  it("lets staff deactivate a seeded location so search stops returning it", async () => {
    const { authHeader } =
      await createAdminSessionWithPlatformPermissions("platform:orders:manage");
    const godawari = await findSeededMunicipality("Godawari", "Lalitpur");

    const response = await request(testApp)
      .patch(`/api/locations/${godawari.id}`)
      .set("Authorization", authHeader)
      .send({ isActive: false });

    expect(response.status).toBe(200);
    expect(await searchLabels("godawari")).toEqual(["Godawari, Kailali"]);
  });
});

describe("locationService.findChain", () => {
  it("orders the chain from the location up to its province", async () => {
    const godawari = await findSeededMunicipality("Godawari", "Lalitpur");
    const district = await findSeededDistrict("Lalitpur");
    const area = await createArea(godawari.id, "Zzyzx Tole");

    const chain = await locationService.findChain(area.id);

    expect(chain).toEqual([area.id, godawari.id, district.id, district.parentId]);
  });

  it("throws LOCATION_NOT_FOUND for an unknown location", async () => {
    await expect(locationService.findChain(UNKNOWN_LOCATION_ID)).rejects.toMatchObject({
      code: "LOCATION_NOT_FOUND",
    });
  });
});

describe("locationService.resolveSelectableLocation", () => {
  it("returns the id, label and country of a municipality", async () => {
    const godawari = await findSeededMunicipality("Godawari", "Lalitpur");

    const selectable = await locationService.resolveSelectableLocation(godawari.id);

    expect(selectable).toEqual({
      locationId: godawari.id,
      label: "Godawari, Lalitpur",
      countryCode: "NP",
    });
  });

  it("accepts an area added under a municipality", async () => {
    const godawari = await findSeededMunicipality("Godawari", "Lalitpur");
    const area = await createArea(godawari.id, "Zzyzx Tole");

    const selectable = await locationService.resolveSelectableLocation(area.id);

    expect(selectable.label).toBe("Zzyzx Tole, Lalitpur");
  });

  it("refuses a district, an inactive municipality and an unknown id", async () => {
    const district = await findSeededDistrict("Lalitpur");
    const godawari = await findSeededMunicipality("Godawari", "Lalitpur");
    await prisma.location.update({ where: { id: godawari.id }, data: { isActive: false } });

    const refusals = await Promise.all(
      [district.id, godawari.id, UNKNOWN_LOCATION_ID].map((locationId) =>
        locationService.resolveSelectableLocation(locationId).catch((error: unknown) => error),
      ),
    );

    expect(refusals).toEqual([
      expect.objectContaining({ code: "LOCATION_NOT_SELECTABLE" }),
      expect.objectContaining({ code: "LOCATION_NOT_SELECTABLE" }),
      expect.objectContaining({ code: "LOCATION_NOT_SELECTABLE" }),
    ]);
  });
});
