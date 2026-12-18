import type { Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";

import {
  buildBrandActor,
  diffTrackedFields,
  hasChanges,
  toAddedField,
  toRemovedField,
} from "./brand-activity.utils.js";

const { requireAuthPrincipal } = vi.hoisted(() => ({
  requireAuthPrincipal: vi.fn(() => ({ userId: "staff-user-id" })),
}));

vi.mock("#middlewares/require-auth.js", () => ({ requireAuthPrincipal }));

const TRACKED_FIELDS = ["name", "price", "tags", "launchedAt"] as const;

describe("diffTrackedFields", () => {
  it("reports only the fields whose value changed, with old and new values", () => {
    const changes = diffTrackedFields(
      { name: "Kurta", price: 2500, tags: ["a"], launchedAt: null },
      { name: "Kurta", price: 2800, tags: ["a"], launchedAt: null },
      TRACKED_FIELDS,
    );

    expect(changes).toEqual({ price: { from: 2500, to: 2800 } });
  });

  it("returns nothing when no tracked field changed", () => {
    const state = { name: "Kurta", price: 2500, tags: ["a"], launchedAt: null };

    expect(hasChanges(diffTrackedFields(state, { ...state }, TRACKED_FIELDS))).toBe(false);
  });

  it("compares lists by content and writes dates as ISO strings", () => {
    const changes = diffTrackedFields(
      { name: "Kurta", price: 1, tags: ["a", "b"], launchedAt: null },
      {
        name: "Kurta",
        price: 1,
        tags: ["a", "c"],
        launchedAt: new Date("2026-12-17T00:00:00.000Z"),
      },
      TRACKED_FIELDS,
    );

    expect(changes).toEqual({
      tags: { from: ["a", "b"], to: ["a", "c"] },
      launchedAt: { from: null, to: "2026-12-17T00:00:00.000Z" },
    });
  });

  it("treats an undefined value as null", () => {
    const changes = diffTrackedFields(
      { name: "Kurta", price: undefined, tags: [], launchedAt: null },
      { name: "Kurta", price: 10, tags: [], launchedAt: null },
      TRACKED_FIELDS,
    );

    expect(changes).toEqual({ price: { from: null, to: 10 } });
  });
});

describe("toAddedField and toRemovedField", () => {
  it("describe a value appearing from nothing", () => {
    expect(toAddedField("Kurta")).toEqual({ from: null, to: "Kurta" });
  });

  it("describe a value disappearing", () => {
    expect(toRemovedField(new Date("2026-12-17T00:00:00.000Z"))).toEqual({
      from: "2026-12-17T00:00:00.000Z",
      to: null,
    });
  });
});

describe("buildBrandActor", () => {
  it("carries the signed-in user and the request address", () => {
    const actor = buildBrandActor({ ip: "203.0.113.7" } as Request, { locals: {} } as Response);

    expect(actor).toEqual({ userId: "staff-user-id", ipAddress: "203.0.113.7" });
  });

  it("carries the brand workspace the request was resolved to", () => {
    const res = { locals: {} } as Response;
    res.locals.brandWorkspace = { organizationId: "organization-id" };

    const actor = buildBrandActor({ ip: "203.0.113.7" } as Request, res);

    expect(actor.workspace).toEqual({ organizationId: "organization-id" });
  });

  it("has no workspace on a main-site request", () => {
    const actor = buildBrandActor({} as Request, { locals: {} } as Response);

    expect(actor).not.toHaveProperty("workspace");
  });

  it("records no address when the request has none", () => {
    const actor = buildBrandActor({} as Request, { locals: {} } as Response);

    expect(actor.ipAddress).toBeNull();
  });
});
