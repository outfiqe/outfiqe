import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "@/shared/lib/apiClient";

import type { BrandApplicationInput } from "../schemas/brandApplication.schema";
import { brandApplicationApi } from "./brandApplicationApi";

vi.mock("@/shared/lib/apiClient", () => ({ apiClient: { post: vi.fn() } }));

const application: BrandApplicationInput = {
  brandName: "Kastha Studio",
  contactName: "Anjesh Shrestha",
  email: "you@example.com",
  phone: "9800000000",
  instagram: "@kasthastudio",
  makesOwnPieces: "MAKES",
};

beforeEach(() => {
  vi.mocked(apiClient.post).mockReset();
});

describe("brandApplicationApi.submit", () => {
  it("sends the chosen place's id and leaves the display label out", async () => {
    await brandApplicationApi.submit({
      ...application,
      location: { locationId: "location-1", label: "Godawari, Lalitpur" },
    });

    expect(apiClient.post).toHaveBeenCalledWith("/brand-applications", {
      ...application,
      locationId: "location-1",
    });
  });

  it("leaves the place out when the brand didn't choose one", async () => {
    await brandApplicationApi.submit(application);

    expect(apiClient.post).toHaveBeenCalledWith("/brand-applications", application);
  });
});
