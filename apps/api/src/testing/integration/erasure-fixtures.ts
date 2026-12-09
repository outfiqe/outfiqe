import { subDays } from "date-fns/subDays";
import request from "supertest";
import { expect } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";

import { DEFAULT_TEST_PASSWORD } from "./auth-fixtures.js";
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

export const closeAccountWithPassword = (authHeader: string) =>
  request(testApp)
    .post("/api/account/closure-request")
    .set("Authorization", authHeader)
    .send({ password: DEFAULT_TEST_PASSWORD });

export const closeAccountAndEndReopenWindow = async (userId: string, authHeader: string) => {
  const closed = await closeAccountWithPassword(authHeader);
  expect(closed.status).toBe(HTTP_STATUS.CREATED);
  await endReopenWindow(userId);
};

export const createClosedAccountPastReopenWindow = async () => {
  const account = await createSignedInUser();
  await closeAccountAndEndReopenWindow(account.userId, account.authHeader);
  return account;
};
