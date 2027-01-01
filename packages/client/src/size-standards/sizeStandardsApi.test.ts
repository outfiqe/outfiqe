import { describe, expect, it } from "vitest";

import { recordRequests } from "../testing/recordRequests";
import { createSizeStandardsApi, type SizeStandardRequestBody } from "./index";

const SAVED_STANDARD = {
  id: "standard-1",
  name: "Tops",
  labels: [{ id: "label-m", label: "M" }],
};

const REQUEST_BODY: SizeStandardRequestBody = { name: "Tops", labels: ["M"] };

const STANDARDS_URL = "/size-standards";

describe("createSizeStandardsApi", () => {
  it("lists the brand's size standards", async () => {
    const { client, requests } = recordRequests([SAVED_STANDARD]);

    await expect(createSizeStandardsApi(client).list()).resolves.toEqual([SAVED_STANDARD]);
    expect(requests[0]).toMatchObject({ method: "get", url: STANDARDS_URL });
  });

  it("rejects a standard it cannot understand", async () => {
    const { client } = recordRequests([{ id: "standard-1" }]);

    await expect(createSizeStandardsApi(client).list()).rejects.toThrow();
  });

  it("creates a standard", async () => {
    const { client, requests } = recordRequests(SAVED_STANDARD);

    await expect(createSizeStandardsApi(client).create(REQUEST_BODY)).resolves.toEqual(
      SAVED_STANDARD,
    );
    expect(requests[0]).toMatchObject({ method: "post", url: STANDARDS_URL, body: REQUEST_BODY });
  });

  it("updates and archives the chosen standard", async () => {
    const { client, requests } = recordRequests(SAVED_STANDARD);
    const sizeStandardsApi = createSizeStandardsApi(client);

    await sizeStandardsApi.update("standard-1", REQUEST_BODY);
    await sizeStandardsApi.archive("standard-1");

    expect(requests[0]).toMatchObject({
      method: "patch",
      url: `${STANDARDS_URL}/standard-1`,
      body: REQUEST_BODY,
    });
    expect(requests[1]).toMatchObject({ method: "delete", url: `${STANDARDS_URL}/standard-1` });
  });
});
