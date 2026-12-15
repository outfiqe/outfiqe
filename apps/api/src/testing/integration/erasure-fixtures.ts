import { subDays } from "date-fns/subDays";
import request from "supertest";
import { expect } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";

import { seedClosureCode, TEST_CLOSURE_CODE } from "./closure-code-fixtures.js";
import { createSignedInUser } from "./policy-fixtures.js";
import { testApp } from "./test-app.js";

const PAST_REOPEN_WINDOW_DAYS = 8;

export const endReopenWindow = (userId: string) =>
  prisma.accountClosureRequest.updateMany({
    where: { userId },
    data: {
      reopenableUntil: subDays(new Date(), 1),
      resolvedAt: subDays(new Date(), PAST_REOPEN_WINDOW_DAYS),
    },
  });

export const closeAccountWithCode = async ({
  userId,
  authHeader,
}: {
  userId: string;
  authHeader: string;
}) => {
  await seedClosureCode(userId);
  return request(testApp)
    .post("/api/account/closure-request")
    .set("Authorization", authHeader)
    .send({ code: TEST_CLOSURE_CODE });
};

export const closeAccountAndEndReopenWindow = async (userId: string, authHeader: string) => {
  const closed = await closeAccountWithCode({ userId, authHeader });
  expect(closed.status).toBe(HTTP_STATUS.CREATED);
  await endReopenWindow(userId);
};

export const createClosedAccountPastReopenWindow = async () => {
  const account = await createSignedInUser();
  await closeAccountAndEndReopenWindow(account.userId, account.authHeader);
  return account;
};
