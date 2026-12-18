import { describe, expect, it, vi } from "vitest";

import {
  adminReplySchema,
  createSupportTicketSchema,
  requesterReplySchema,
} from "./support.schemas.js";

vi.mock("#storage/storage.js", async () => {
  const { createLocalDiskStorageProvider } =
    await import("#storage/providers/local-disk.provider.js");
  return { storage: createLocalDiskStorageProvider("uploads", "https://api.outfiqe.test") };
});

const STORED_ATTACHMENT_URL = "https://api.outfiqe.test/uploads/3f2a9c1e.png";

const attachmentSchemas = [
  [
    "a new ticket",
    createSupportTicketSchema,
    {
      category: "ORDER_ISSUE",
      subject: "Where is my order?",
      message: "It has been eight days and nothing has arrived yet.",
    },
  ],
  ["a requester reply", requesterReplySchema, { body: "Here is the photo." }],
  ["a staff reply", adminReplySchema, { body: "Here is the label.", visibility: "PUBLIC" }],
] as const;

describe.each(attachmentSchemas)("attachment links on %s", (_name, schema, messageBody) => {
  const parseWithAttachment = (attachmentUrl: string) =>
    schema.safeParse({ ...messageBody, attachmentUrls: [attachmentUrl] });

  it("accepts a file stored by this app", () => {
    expect(parseWithAttachment(STORED_ATTACHMENT_URL).success).toBe(true);
  });

  it("accepts a message with no attachments", () => {
    expect(schema.safeParse(messageBody).success).toBe(true);
  });

  it.each([
    "https://files.example.com/uploads/3f2a9c1e.png",
    "https://api.outfiqe.test.example.com/uploads/3f2a9c1e.png",
    "https://api.outfiqe.test/uploads/../3f2a9c1e.png",
    "https://api.outfiqe.test/other/3f2a9c1e.png",
    "javascript:alert(1)",
    "not a url",
  ])("rejects %s", (attachmentUrl) => {
    expect(parseWithAttachment(attachmentUrl).success).toBe(false);
  });
});
