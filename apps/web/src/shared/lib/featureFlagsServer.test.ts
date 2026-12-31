import { beforeEach, describe, expect, it, vi } from "vitest";

import { isFeatureOnForEveryoneServer } from "./featureFlagsServer";
import { serverApiRequest } from "./serverApiClient";

vi.mock("server-only", () => ({}));
vi.mock("./serverApiClient", () => ({ serverApiRequest: vi.fn() }));

describe("isFeatureOnForEveryoneServer", () => {
  beforeEach(() => {
    vi.mocked(serverApiRequest).mockReset();
  });

  it("is on only for a feature the API lists for signed-out visitors", async () => {
    vi.mocked(serverApiRequest).mockResolvedValue({ enabledKeys: ["audience_filter"] });

    await expect(isFeatureOnForEveryoneServer("audience_filter")).resolves.toBe(true);
    await expect(isFeatureOnForEveryoneServer("size_fit")).resolves.toBe(false);
  });

  it("is off when the flags can't be loaded", async () => {
    vi.mocked(serverApiRequest).mockRejectedValue(new Error("offline"));

    await expect(isFeatureOnForEveryoneServer("audience_filter")).resolves.toBe(false);
  });
});
