import request from "supertest";
import { describe, expect, it } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { SupportAuthorKind, SupportVisibility } from "#generated/prisma/enums.js";
import { createUser, insertRefreshToken } from "#test/integration/auth-fixtures.js";
import { createOrder } from "#test/integration/order-fixtures.js";
import { authHeaderFor, createTicketFixture } from "#test/integration/support-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const createMessage = (
  ticketId: string,
  authorUserId: string,
  authorKind: SupportAuthorKind,
  visibility: SupportVisibility,
  body: string,
) =>
  prisma.supportMessage.create({
    data: { ticketId, authorUserId, authorKind, visibility, body },
  });

describe("GET /api/account/data-export", () => {
  it("returns the caller's own records and nothing secret, internal or about other people", async () => {
    const { user: caller } = await createUser();
    const { user: otherPerson } = await createUser();
    const { user: staff } = await createUser();
    await insertRefreshToken(caller.id);
    const ownOrder = await createOrder(caller.id);
    const otherOrder = await createOrder(otherPerson.id);
    const ownTicket = await createTicketFixture({
      requesterUserId: caller.id,
      assigneeUserId: staff.id,
    });
    const otherTicket = await createTicketFixture({
      requesterUserId: otherPerson.id,
      subject: "Another person's private subject",
    });
    await createMessage(
      ownTicket.id,
      caller.id,
      SupportAuthorKind.REQUESTER,
      SupportVisibility.PUBLIC,
      "My own message",
    );
    await createMessage(
      ownTicket.id,
      staff.id,
      SupportAuthorKind.STAFF,
      SupportVisibility.PUBLIC,
      "A staff reply",
    );
    await createMessage(
      ownTicket.id,
      staff.id,
      SupportAuthorKind.STAFF,
      SupportVisibility.INTERNAL,
      "An internal staff note",
    );

    const response = await request(testApp)
      .get("/api/account/data-export")
      .set("Authorization", authHeaderFor(caller.id));

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.body.data.profile).toMatchObject({ id: caller.id, email: caller.email });
    expect(response.body.data.orders).toMatchObject([{ id: ownOrder.id }]);
    expect(response.body.data.supportTickets).toMatchObject([
      { messages: [{ body: "My own message" }] },
    ]);
    expect(response.body.data.supportTickets).toHaveLength(1);
    expect(response.body.data.truncatedCollections).toEqual([]);

    const exported = JSON.stringify(response.body.data);
    const mustNotAppear = [
      caller.passwordHash ?? "",
      "passwordHash",
      "tokenHash",
      "refreshToken",
      "reopenToken",
      "suspensionReason",
      "contentFlagCount",
      "assignee",
      "priority",
      "accountNumber",
      "A staff reply",
      "An internal staff note",
      staff.id,
      staff.email,
      otherPerson.id,
      otherPerson.email,
      otherOrder.id,
      otherTicket.subject,
    ];
    for (const secret of mustNotAppear) {
      expect(exported).not.toContain(secret);
    }
  });

  it("needs a signed in account", async () => {
    const response = await request(testApp).get("/api/account/data-export");

    expect(response.status).toBe(HTTP_STATUS.UNAUTHORIZED);
  });
});
