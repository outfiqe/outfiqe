import { subDays } from "date-fns/subDays";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { SupportCategory, SupportStatus } from "#generated/prisma/enums.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import { createSignedInUser } from "#test/integration/policy-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const OLDER_THAN_THE_RESPONSE_PERIOD_DAYS = 20;

const createTicket = (
  requesterUserId: string,
  category: SupportCategory,
  status: SupportStatus = SupportStatus.OPEN,
) =>
  prisma.supportTicket.create({
    data: {
      requesterUserId,
      requesterEmail: "requester@example.test",
      requesterName: "Example Requester",
      category,
      status,
      subject: `${category} ${status}`,
      createdAt: subDays(new Date(), OLDER_THAN_THE_RESPONSE_PERIOD_DAYS),
    },
  });

describe("complaint response dates", () => {
  it("lets the platform list only overdue complaints and shows the requester the date", async () => {
    const admin = await createAdminSession();
    const requester = await createSignedInUser();
    const overdue = await createTicket(requester.userId, SupportCategory.DELIVERY);
    await createTicket(requester.userId, SupportCategory.DELIVERY, SupportStatus.RESOLVED);
    await createTicket(requester.userId, SupportCategory.FEEDBACK);

    const platformList = await request(testApp)
      .get("/api/support/admin/tickets?overdue=true")
      .set("Authorization", admin.authHeader);
    const ownTicket = await request(testApp)
      .get(`/api/support/tickets/mine/${overdue.id}`)
      .set("Authorization", requester.authHeader);

    expect(platformList.status).toBe(HTTP_STATUS.OK);
    expect(platformList.body.data.tickets).toMatchObject([
      { id: overdue.id, isResponseOverdue: true },
    ]);
    expect(platformList.body.data.tickets).toHaveLength(1);
    expect(ownTicket.body.data).toMatchObject({ isResponseOverdue: true });
    expect(ownTicket.body.data.responseDueAt).toEqual(expect.any(String));
  });
});
