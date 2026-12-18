import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/shared/lib/apiClient";

import { locationApi } from "./locationApi";

vi.mock("@/shared/lib/apiClient", () => ({ apiClient: { get: vi.fn() } }));

const godawariView = {
  id: "location-godawari",
  level: "MUNICIPALITY",
  name: "Godawari Municipality",
  shortName: "Godawari",
  nameNe: null,
  label: "Godawari, Lalitpur",
  path: [{ id: "location-lalitpur", level: "DISTRICT", shortName: "Lalitpur" }],
};

const bagmatiChild = {
  id: "location-bagmati",
  level: "PROVINCE",
  name: "Bagmati Province",
  shortName: "Bagmati",
  nameNe: null,
  hasChildren: true,
  isDeliverable: true,
};

const pokharaCity = {
  id: "location-pokhara",
  name: "Pokhara Metropolitan City",
  shortName: "Pokhara",
  label: "Pokhara, Kaski",
  districtName: "Kaski",
  isDeliverable: true,
};

beforeEach(() => {
  vi.mocked(apiClient.get).mockReset();
});

describe("locationApi", () => {
  it("lists the cities of a province with their delivery state", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      success: true,
      message: "OK",
      data: { cities: [pokharaCity] },
    });

    const cities = await locationApi.listCities("location-gandaki");

    expect(apiClient.get).toHaveBeenCalledWith("/locations/cities", {
      params: { provinceId: "location-gandaki" },
    });
    expect(cities).toEqual([pokharaCity]);
  });

  it("lists the provinces when there is no parent", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      success: true,
      message: "OK",
      data: { locations: [bagmatiChild] },
    });

    const provinces = await locationApi.listChildren(null);

    expect(apiClient.get).toHaveBeenCalledWith("/locations", { params: {} });
    expect(provinces).toEqual([bagmatiChild]);
  });

  it("lists the children of a place", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      success: true,
      message: "OK",
      data: { locations: [] },
    });

    await locationApi.listChildren("location-bagmati");

    expect(apiClient.get).toHaveBeenCalledWith("/locations", {
      params: { parentId: "location-bagmati" },
    });
  });

  it("fetches one place with its label", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      success: true,
      message: "OK",
      data: godawariView,
    });

    const location = await locationApi.get("location-godawari");

    expect(apiClient.get).toHaveBeenCalledWith("/locations/location-godawari");
    expect(location.label).toBe("Godawari, Lalitpur");
  });

  it("rejects a response that is not a place", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      success: true,
      message: "OK",
      data: { nope: true },
    });

    await expect(locationApi.get("location-godawari")).rejects.toThrow();
  });
});
