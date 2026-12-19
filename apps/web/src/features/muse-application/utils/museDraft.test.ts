import { beforeEach, describe, expect, it } from "vitest";

import {
  MUSE_APPLICATION_METHOD,
  MUSE_DRAFT_STORAGE_KEY_PREFIX,
} from "../constants/museApplication.constants";
import { EMPTY_MUSE_APPLICATION_FORM_VALUES } from "./museApplicationPayload";
import {
  buildMuseDraft,
  clearMuseDraft,
  isMuseDraftEmpty,
  loadMuseDraft,
  saveMuseDraft,
} from "./museDraft";

const USER_ID = "user-1";
const STORAGE_KEY = `${MUSE_DRAFT_STORAGE_KEY_PREFIX}${USER_ID}`;

const filledDraft = () =>
  buildMuseDraft(
    {
      ...EMPTY_MUSE_APPLICATION_FORM_VALUES,
      method: MUSE_APPLICATION_METHOD.OUTFIT_PHOTOS,
      introduction: "I love thrifting and layering.",
      styleInterests: ["minimal", "boho"],
      acceptsTerms: true,
      marketingOptIn: true,
    },
    [{ assetId: "asset-1", url: "https://cdn.test/photo-1.jpg" }],
  );

describe("muse draft storage", () => {
  beforeEach(() => window.localStorage.clear());

  it("saves a draft and loads the same answers back", () => {
    const draft = filledDraft();

    saveMuseDraft(USER_ID, draft);

    expect(loadMuseDraft(USER_ID)).toEqual(draft);
  });

  it("never stores consents", () => {
    saveMuseDraft(USER_ID, filledDraft());

    const storedText = window.localStorage.getItem(STORAGE_KEY) ?? "";
    expect(storedText).not.toContain("acceptsTerms");
    expect(storedText).not.toContain("marketingOptIn");
    expect(storedText).not.toContain("confirmsAccuracy");
  });

  it("keeps drafts apart per user", () => {
    saveMuseDraft(USER_ID, filledDraft());

    expect(loadMuseDraft("user-2")).toBeNull();
  });

  it("drops an untouched draft instead of storing it", () => {
    saveMuseDraft(USER_ID, filledDraft());

    saveMuseDraft(USER_ID, buildMuseDraft(EMPTY_MUSE_APPLICATION_FORM_VALUES, []));

    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("clears a draft", () => {
    saveMuseDraft(USER_ID, filledDraft());

    clearMuseDraft(USER_ID);

    expect(loadMuseDraft(USER_ID)).toBeNull();
  });

  it.each([
    ["text that is not JSON", "not json{"],
    ["JSON of the wrong shape", JSON.stringify({ introduction: 5 })],
    ["a draft from an older version", JSON.stringify({ ...filledDraft(), version: 0 })],
    [
      "a draft with a style that no longer exists",
      JSON.stringify({ ...filledDraft(), styleInterests: ["retired-style"] }),
    ],
  ])("ignores and removes %s", (_description, storedText) => {
    window.localStorage.setItem(STORAGE_KEY, storedText);

    expect(loadMuseDraft(USER_ID)).toBeNull();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("recognises an empty draft", () => {
    expect(isMuseDraftEmpty(buildMuseDraft(EMPTY_MUSE_APPLICATION_FORM_VALUES, []))).toBe(true);
    expect(isMuseDraftEmpty(filledDraft())).toBe(false);
  });
});
