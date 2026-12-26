import { MUSE_APPLICANT_NOTE_MAX_LENGTH, MUSE_TERMS_VERSION } from "@outfiqe/utils";
import { describe, expect, it } from "vitest";

import {
  createMuseApplicationSchema,
  updateMuseApplicationSchema,
} from "./muse-application.schemas.js";
import { createMuseInviteSchema } from "./muse-invite.schemas.js";

const INVITEE_ID = "0f1f0b2c-3d4e-4a5b-8c6d-7e8f9a0b1c2d";

const submissionBody = (overrides: Record<string, unknown> = {}) => ({
  termsVersion: MUSE_TERMS_VERSION,
  acceptsTerms: true,
  ...overrides,
});

describe("createMuseApplicationSchema", () => {
  it("accepts an application that only accepts the terms", () => {
    expect(createMuseApplicationSchema.safeParse(submissionBody()).success).toBe(true);
  });

  it("accepts an optional note and trims it", () => {
    const parsed = createMuseApplicationSchema.safeParse(
      submissionBody({ introduction: "  I style thrifted pieces.  " }),
    );

    expect(parsed.data?.introduction).toBe("I style thrifted pieces.");
  });

  it("defaults the marketing opt-in to false and refuses a non-boolean", () => {
    expect(createMuseApplicationSchema.safeParse(submissionBody()).data?.marketingOptIn).toBe(
      false,
    );
    expect(
      createMuseApplicationSchema.safeParse(submissionBody({ marketingOptIn: "yes" })).success,
    ).toBe(false);
  });

  it("refuses a note longer than the maximum", () => {
    const parsed = createMuseApplicationSchema.safeParse(
      submissionBody({ introduction: "a".repeat(MUSE_APPLICANT_NOTE_MAX_LENGTH + 1) }),
    );

    expect(parsed.success).toBe(false);
  });

  it("refuses an application that does not accept the terms", () => {
    expect(
      createMuseApplicationSchema.safeParse(submissionBody({ acceptsTerms: false })).success,
    ).toBe(false);
  });
});

describe("updateMuseApplicationSchema", () => {
  it("accepts an empty note so the applicant can clear it", () => {
    expect(updateMuseApplicationSchema.safeParse({ introduction: "" }).success).toBe(true);
  });

  it("refuses an update without a note", () => {
    expect(updateMuseApplicationSchema.safeParse({}).success).toBe(false);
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
