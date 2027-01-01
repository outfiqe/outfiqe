import { describe, expect, it } from "vitest";

import { recordRequests } from "../testing/recordRequests";
import { createChatApi } from "./index";

describe("createChatApi", () => {
  it("reads and changes the chat setting", async () => {
    const { client, requests } = recordRequests({ isChatEnabled: false });
    const chatApi = createChatApi(client);

    expect(await chatApi.getSettings()).toEqual({ isChatEnabled: false });
    expect(await chatApi.updateSettings(false)).toEqual({ isChatEnabled: false });
    expect(requests).toMatchObject([
      { method: "get", url: "/chat/settings" },
      { method: "patch", url: "/chat/settings", body: { isChatEnabled: false } },
    ]);
  });

  it("lists blocked people, from the first page when no cursor is given", async () => {
    const { client, requests } = recordRequests({ blocks: [], nextCursor: null });
    const chatApi = createChatApi(client);

    await chatApi.listBlocks();
    await chatApi.listBlocks({ cursor: "next" });

    expect(requests.map(({ params }) => params)).toEqual([{}, { cursor: "next" }]);
  });

  it("returns only the contacts from a search", async () => {
    const { client, requests } = recordRequests({ contacts: [{ id: "user-1" }] });

    expect(await createChatApi(client).searchContacts("sita")).toEqual([{ id: "user-1" }]);
    expect(requests).toMatchObject([{ url: "/chat/blocks/search", params: { q: "sita" } }]);
  });

  it("blocks and unblocks a person", async () => {
    const { client, requests } = recordRequests({});
    const chatApi = createChatApi(client);

    await chatApi.blockUser("user-1");
    await chatApi.unblockUser("user-1");

    expect(requests).toMatchObject([
      { method: "post", url: "/chat/blocks/user-1" },
      { method: "delete", url: "/chat/blocks/user-1" },
    ]);
  });
});
