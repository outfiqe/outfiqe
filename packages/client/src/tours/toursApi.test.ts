import { describe, expect, it } from "vitest";

import { recordRequests } from "../testing/recordRequests";
import { createToursApi, TOUR_OUTCOME } from "./index";

const SAVED_TOUR = {
  tourKey: "brand-dashboard",
  version: 1,
  outcome: TOUR_OUTCOME.COMPLETED,
  updatedAt: "2026-09-01T00:00:00.000Z",
};

describe("createToursApi", () => {
  it("returns the saved tours", async () => {
    const { client, requests } = recordRequests({ tours: [SAVED_TOUR] });

    await expect(createToursApi(client).listMine()).resolves.toEqual({ tours: [SAVED_TOUR] });
    expect(requests[0]).toMatchObject({ method: "get", url: "/tours/me" });
  });

  it("keeps a tour key this build does not know about instead of failing", async () => {
    const futureTour = { ...SAVED_TOUR, tourKey: "future-dashboard" };
    const { client } = recordRequests({ tours: [futureTour] });

    await expect(createToursApi(client).listMine()).resolves.toEqual({ tours: [futureTour] });
  });

  it("rejects an outcome it cannot understand", async () => {
    const { client } = recordRequests({ tours: [{ ...SAVED_TOUR, outcome: "PAUSED" }] });

    await expect(createToursApi(client).listMine()).rejects.toThrow();
  });

  it("saves the version and outcome to the tour's own URL", async () => {
    const { client, requests } = recordRequests(SAVED_TOUR);

    const savedTour = await createToursApi(client).recordOutcome({
      tourKey: "brand-dashboard",
      version: 1,
      outcome: TOUR_OUTCOME.COMPLETED,
    });

    expect(savedTour).toEqual(SAVED_TOUR);
    expect(requests[0]).toMatchObject({
      method: "put",
      url: "/tours/me/brand-dashboard",
      body: { version: 1, outcome: TOUR_OUTCOME.COMPLETED },
    });
  });
});
