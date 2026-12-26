import { describe, expect, it } from "vitest";

import {
  buildPolicyDocumentPath,
  SHOPPER_SIGNUP_POLICY_DOCUMENT_TYPES,
  SIGNUP_POLICY_DOCUMENT_TYPES,
} from "./index";

describe("buildPolicyDocumentPath", () => {
  it("points at the page of the document", () => {
    expect(SIGNUP_POLICY_DOCUMENT_TYPES.map(buildPolicyDocumentPath)).toEqual([
      "/legal/terms",
      "/legal/privacy",
    ]);
  });

  it("adds the community guidelines to what a shopper accepts at signup", () => {
    expect(SHOPPER_SIGNUP_POLICY_DOCUMENT_TYPES.map(buildPolicyDocumentPath)).toEqual([
      "/legal/terms",
      "/legal/privacy",
      "/legal/community-guidelines",
    ]);
  });
});
