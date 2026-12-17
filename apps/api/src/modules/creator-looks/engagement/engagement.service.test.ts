import { beforeEach, describe, expect, it, vi } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { AppError } from "#middlewares/error-handler.js";

import { creatorLookEngagementService } from "./engagement.service.js";

const { assertCanEngage, requireActiveLook, saveLook, publishEvent } = vi.hoisted(() => ({
  assertCanEngage: vi.fn(),
  requireActiveLook: vi.fn(),
  saveLook: vi.fn(),
  publishEvent: vi.fn(),
}));

vi.mock("#lib/engagement-guard.utils.js", () => ({ assertCanEngage }));
vi.mock("../creator-look.guards.js", () => ({ requireActiveLook }));
vi.mock("./engagement.repository.js", () => ({
  creatorLookEngagementRepository: { save: saveLook },
}));
vi.mock("#events/event-bus.js", () => ({
  DomainEvents: { LOOK_SAVED: "look.saved" },
  eventBus: { publish: publishEvent },
}));

const LOOK_ID = "look-id";
const USER_ID = "user-id";
const CREATOR_ID = "creator-id";

describe("creatorLookEngagementService.save", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireActiveLook.mockResolvedValue({ creatorId: CREATOR_ID });
    saveLook.mockResolvedValue({ saveCount: 1 });
  });

  it("saves the look and announces it for an account allowed to engage", async () => {
    const outcome = await creatorLookEngagementService.save(LOOK_ID, USER_ID);

    expect(outcome).toEqual({ saved: true, saveCount: 1 });
    expect(assertCanEngage).toHaveBeenCalledWith(USER_ID);
    expect(publishEvent).toHaveBeenCalledWith("look.saved", {
      lookId: LOOK_ID,
      creatorId: CREATOR_ID,
      userId: USER_ID,
    });
  });

  it("refuses a work account before touching the look", async () => {
    assertCanEngage.mockRejectedValue(
      new AppError("ADMIN_CANNOT_ENGAGE", "not allowed", HTTP_STATUS.FORBIDDEN),
    );

    await expect(creatorLookEngagementService.save(LOOK_ID, USER_ID)).rejects.toMatchObject({
      code: "ADMIN_CANNOT_ENGAGE",
    });
    expect(requireActiveLook).not.toHaveBeenCalled();
    expect(saveLook).not.toHaveBeenCalled();
    expect(publishEvent).not.toHaveBeenCalled();
  });
});
