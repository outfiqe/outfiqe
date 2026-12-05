import request from "supertest";
import { describe, expect, it } from "vitest";

import { testApp } from "#test/integration/test-app.js";

import { MAX_SUPPORT_REOPENS_PER_WINDOW } from "./support.constants.js";

const UNKNOWN_REOPEN_TOKEN = "a".repeat(64);

const reopenFrom = (visitorIp: string) =>
  request(testApp)
    .post(`/api/support/reopen/${UNKNOWN_REOPEN_TOKEN}`)
    .set("X-Forwarded-For", visitorIp);

describe("POST /api/support/reopen/:token limit", () => {
  it("limits one visitor address without affecting another", async () => {
    for (let attempt = 0; attempt < MAX_SUPPORT_REOPENS_PER_WINDOW; attempt += 1) {
      const allowed = await reopenFrom("103.129.10.20");
      expect(allowed.status).not.toBe(429);
    }

    const refused = await reopenFrom("103.129.10.20");
    const otherVisitor = await reopenFrom("103.129.10.21");

    expect(refused.status).toBe(429);
    expect(Number(refused.headers["retry-after"])).toBeGreaterThan(0);
    expect(otherVisitor.status).not.toBe(429);
  });
});
