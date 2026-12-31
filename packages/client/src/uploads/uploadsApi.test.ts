import { describe, expect, it } from "vitest";

import { recordRequests } from "../testing/recordRequests";
import { createUploadsApi } from "./index";

const photo = new File(["photo"], "photo.jpg", { type: "image/jpeg" });

describe("createUploadsApi", () => {
  it("returns the address of each uploaded file", async () => {
    const { client, requests } = recordRequests({ files: [{ url: "/photo.jpg", key: "photo" }] });

    expect(await createUploadsApi(client).upload([photo])).toEqual(["/photo.jpg"]);
    expect(requests[0]).toMatchObject({ method: "post", url: "/uploads" });
  });

  it("returns the address and the asset id from the image pipeline", async () => {
    const { client, requests } = recordRequests({
      files: [{ url: "/photo.jpg", key: "photo", assetId: "asset-1" }],
    });

    expect(await createUploadsApi(client).uploadWithPipeline([photo])).toEqual([
      { url: "/photo.jpg", assetId: "asset-1" },
    ]);
    expect(requests[0]).toMatchObject({ method: "post", url: "/uploads/pipeline" });
  });

  it("rejects a response without file addresses", async () => {
    const { client } = recordRequests({ files: [{ key: "photo" }] });

    await expect(createUploadsApi(client).upload([photo])).rejects.toThrow();
  });
});
