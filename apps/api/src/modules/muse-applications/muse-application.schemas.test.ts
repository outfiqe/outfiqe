import { MUSE_TERMS_VERSION } from "@outfiqe/utils";
import { describe, expect, it } from "vitest";

import { MuseApplicationMethod, MuseSocialPlatform } from "#generated/prisma/enums.js";

import { createMuseApplicationSchema } from "./muse-application.schemas.js";
import { createMuseInviteSchema } from "./muse-invite.schemas.js";

const INVITEE_ID = "0f1f0b2c-3d4e-4a5b-8c6d-7e8f9a0b1c2d";

const onPlatformBody = (overrides: Record<string, unknown> = {}) => ({
  method: MuseApplicationMethod.ON_PLATFORM,
  introduction: "I style thrifted pieces into everyday looks around Kathmandu.",
  whyMuse: "I want to show real people how to dress well on a student budget.",
  styleInterests: ["streetwear"],
  termsVersion: MUSE_TERMS_VERSION,
  acceptsTerms: true,
  confirmsAccuracy: true,
  confirmsContentRights: true,
  consentsToReview: true,
  ...overrides,
});

describe("createMuseApplicationSchema on-platform method", () => {
  it("accepts an application with no photos and no social profile", () => {
    expect(createMuseApplicationSchema.safeParse(onPlatformBody()).success).toBe(true);
  });

  it("accepts a social profile as supporting info when it is complete", () => {
    const parsed = createMuseApplicationSchema.safeParse(
      onPlatformBody({
        socialPlatform: MuseSocialPlatform.INSTAGRAM,
        socialProfile: "@sita.style",
        profileIsPublic: true,
        profileHasFashionContent: true,
        ownsProfile: true,
      }),
    );

    expect(parsed.success).toBe(true);
  });

  it("refuses a social profile without its confirmations", () => {
    const parsed = createMuseApplicationSchema.safeParse(
      onPlatformBody({ socialPlatform: MuseSocialPlatform.INSTAGRAM, socialProfile: "@sita" }),
    );

    expect(parsed.success).toBe(false);
  });
});

describe("createMuseInviteSchema", () => {
  it("accepts a user id or a handle, never both or neither", () => {
    expect(createMuseInviteSchema.safeParse({ userId: INVITEE_ID }).success).toBe(true);
    expect(createMuseInviteSchema.safeParse({ handle: "@Sita_Style" }).data?.handle).toBe(
      "sita_style",
    );
    expect(createMuseInviteSchema.safeParse({}).success).toBe(false);
    expect(createMuseInviteSchema.safeParse({ userId: INVITEE_ID, handle: "sita" }).success).toBe(
      false,
    );
  });
});
