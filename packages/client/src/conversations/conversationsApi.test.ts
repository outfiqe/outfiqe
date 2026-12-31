import { describe, expect, it } from "vitest";

import { recordRequests } from "../testing/recordRequests";
import { type ConversationsApi, createConversationsApi } from "./index";

const RESPONSE = { id: "chat-1" };

type RequestCase = {
  name: string;
  send: (api: ConversationsApi) => Promise<unknown>;
  expectedRequest: { method: string; url: string; params?: unknown; body?: unknown };
};

const REQUESTS_THAT_RETURN_DATA: RequestCase[] = [
  {
    name: "starts a conversation",
    send: (api) => api.startConversation("user-1"),
    expectedRequest: { method: "post", url: "/conversations", body: { userId: "user-1" } },
  },
  {
    name: "opens a conversation",
    send: (api) => api.getConversation("chat-1"),
    expectedRequest: { method: "get", url: "/conversations/chat-1" },
  },
  {
    name: "lists conversations from the first page",
    send: (api) => api.listConversations(),
    expectedRequest: { method: "get", url: "/conversations", params: {} },
  },
  {
    name: "searches conversations",
    send: (api) => api.listConversations({ q: "sita" }),
    expectedRequest: { method: "get", url: "/conversations", params: { q: "sita" } },
  },
  {
    name: "lists messages",
    send: (api) => api.listMessages("chat-1"),
    expectedRequest: { method: "get", url: "/conversations/chat-1/messages", params: {} },
  },
  {
    name: "sends a message",
    send: (api) => api.sendMessage("chat-1", { body: "Namaste" }),
    expectedRequest: {
      method: "post",
      url: "/conversations/chat-1/messages",
      body: { body: "Namaste" },
    },
  },
  {
    name: "renames a group",
    send: (api) => api.renameGroup("chat-1", "Dashain"),
    expectedRequest: { method: "patch", url: "/conversations/chat-1", body: { name: "Dashain" } },
  },
  {
    name: "lists group members",
    send: (api) => api.listGroupMembers("chat-1"),
    expectedRequest: { method: "get", url: "/conversations/chat-1/members" },
  },
  {
    name: "adds group members",
    send: (api) => api.addGroupMembers("chat-1", ["user-1"]),
    expectedRequest: {
      method: "post",
      url: "/conversations/chat-1/members",
      body: { userIds: ["user-1"] },
    },
  },
  {
    name: "changes a member's role",
    send: (api) => api.changeGroupMemberRole("chat-1", "user-1", "ADMIN"),
    expectedRequest: {
      method: "patch",
      url: "/conversations/chat-1/members/user-1",
      body: { role: "ADMIN" },
    },
  },
  {
    name: "removes a member",
    send: (api) => api.removeGroupMember("chat-1", "user-1"),
    expectedRequest: { method: "delete", url: "/conversations/chat-1/members/user-1" },
  },
];

const REQUESTS_WITHOUT_DATA: RequestCase[] = [
  {
    name: "marks a conversation as read",
    send: (api) => api.markConversationRead("chat-1"),
    expectedRequest: { method: "patch", url: "/conversations/chat-1/read" },
  },
  {
    name: "leaves a group",
    send: (api) => api.leaveGroup("chat-1"),
    expectedRequest: { method: "post", url: "/conversations/chat-1/leave" },
  },
];

describe("createConversationsApi", () => {
  it.each(REQUESTS_THAT_RETURN_DATA)("$name", async ({ send, expectedRequest }) => {
    const { client, requests } = recordRequests(RESPONSE);

    expect(await send(createConversationsApi(client))).toEqual(RESPONSE);
    expect(requests).toMatchObject([expectedRequest]);
  });

  it.each(REQUESTS_WITHOUT_DATA)("$name", async ({ send, expectedRequest }) => {
    const { client, requests } = recordRequests({});

    expect(await send(createConversationsApi(client))).toBeUndefined();
    expect(requests).toMatchObject([expectedRequest]);
  });

  it("creates a group with an idempotency key, so a retry can't create it twice", async () => {
    const { client, requests } = recordRequests(RESPONSE);

    await createConversationsApi(client).createGroup(
      { name: "Tihar", memberIds: ["user-1"] },
      "key-1",
    );

    expect(requests).toMatchObject([
      {
        method: "post",
        url: "/conversations/groups",
        headers: { "Idempotency-Key": "key-1" },
      },
    ]);
  });
});
