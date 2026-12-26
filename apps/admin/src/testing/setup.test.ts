import { describe, expect, it } from "vitest";

describe("test environment", () => {
  it("can stream a file the way browsers do", async () => {
    const file = new Blob(["Order ID"]);

    expect(await new Response(file.stream()).text()).toBe("Order ID");
  });
});
