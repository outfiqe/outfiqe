import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  AccountClosureSource,
  AccountClosureStatus,
  AccountStatus,
  CommissionStatus,
  WithdrawOwnerType,
} from "#generated/prisma/enums.js";
import {
  CLOSURE_REQUEST_VOID_REASON,
  CLOSURE_REVIEW_HOLD_REASON,
} from "#modules/commissions/commission.constants.js";
import { commissionService } from "#modules/commissions/commission.service.js";
import { getPayableBalance } from "#modules/withdraw/withdraw.balance.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import { createSignedInUser } from "#test/integration/policy-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import { grantAvailableCommission } from "#test/integration/withdraw-fixtures.js";

const { sendEmailMock } = vi.hoisted(() => ({ sendEmailMock: vi.fn() }));

vi.mock("#lib/email.utils.js", () => ({ sendEmail: sendEmailMock }));

const HELD_COMMISSION_AMOUNT = 400;

beforeEach(() => {
  sendEmailMock.mockReset();
  sendEmailMock.mockResolvedValue(true);
});

const createPendingClosureRequest = (userId: string) =>
  prisma.accountClosureRequest.create({
    data: {
      userId,
      source: AccountClosureSource.SELF_SERVICE,
      confirmationCode: `code-${userId}`,
    },
  });

const holdCommissionForClosureRequest = async (
  creatorId: string,
  closureRequestId: string,
  status: CommissionStatus,
) => {
  const commission = await grantAvailableCommission(creatorId, HELD_COMMISSION_AMOUNT);
  return prisma.creatorCommission.update({
    where: { id: commission.id },
    data: {
      status,
      heldAt: new Date(),
      heldReason: CLOSURE_REVIEW_HOLD_REASON,
      heldForClosureRequestId: closureRequestId,
    },
  });
};

const findCommission = (commissionId: string) =>
  prisma.creatorCommission.findUniqueOrThrow({ where: { id: commissionId } });

describe("earnings held while a closure request is reviewed", () => {
  it("releases the held earnings when staff decline the request", async () => {
    const staff = await createAdminSession();
    const holder = await createSignedInUser();
    const closureRequest = await createPendingClosureRequest(holder.userId);
    const held = await holdCommissionForClosureRequest(
      holder.userId,
      closureRequest.id,
      CommissionStatus.PENDING,
    );

    const response = await request(testApp)
      .post(`/api/platform/account-closure-requests/${closureRequest.id}/cancel`)
      .set("Authorization", staff.authHeader)
      .send({});

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(await findCommission(held.id)).toMatchObject({
      status: CommissionStatus.PENDING,
      heldAt: null,
      heldReason: null,
      heldForClosureRequestId: null,
    });
  });

  it("releases the held earnings when the holder withdraws the request", async () => {
    const holder = await createSignedInUser();
    const closureRequest = await createPendingClosureRequest(holder.userId);
    const held = await holdCommissionForClosureRequest(
      holder.userId,
      closureRequest.id,
      CommissionStatus.PENDING,
    );

    const response = await request(testApp)
      .delete("/api/account/closure-request")
      .set("Authorization", holder.authHeader);

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(await findCommission(held.id)).toMatchObject({
      heldAt: null,
      heldForClosureRequestId: null,
    });
    expect(
      await prisma.accountClosureRequest.findUniqueOrThrow({ where: { id: closureRequest.id } }),
    ).toMatchObject({ status: AccountClosureStatus.CANCELLED });
  });

  it("voids the held earnings when the closure completes, without blocking it", async () => {
    const staff = await createAdminSession();
    const holder = await createSignedInUser();
    const closureRequest = await createPendingClosureRequest(holder.userId);
    const held = await holdCommissionForClosureRequest(
      holder.userId,
      closureRequest.id,
      CommissionStatus.PENDING,
    );

    const response = await request(testApp)
      .post(`/api/platform/account-closure-requests/${closureRequest.id}/complete`)
      .set("Authorization", staff.authHeader)
      .send({ note: "Confirmed with the account holder" });

    expect(response.status).toBe(HTTP_STATUS.OK);
    expect(await findCommission(held.id)).toMatchObject({
      status: CommissionStatus.VOIDED,
      voidedReason: CLOSURE_REQUEST_VOID_REASON,
    });
    expect(await prisma.user.findUniqueOrThrow({ where: { id: holder.userId } })).toMatchObject({
      accountStatus: AccountStatus.CLOSURE_REQUESTED,
    });
  });

  it("keeps held earnings out of the payable balance even once they are available", async () => {
    const holder = await createSignedInUser();
    const closureRequest = await createPendingClosureRequest(holder.userId);
    await holdCommissionForClosureRequest(
      holder.userId,
      closureRequest.id,
      CommissionStatus.AVAILABLE,
    );

    const payableBalance = await getPayableBalance({
      ownerType: WithdrawOwnerType.CREATOR,
      creatorId: holder.userId,
    });

    expect(payableBalance).toBe(0);
  });

  it("does not let the generic staff release free earnings held for a closure review", async () => {
    const staff = await createAdminSession();
    const holder = await createSignedInUser();
    const closureRequest = await createPendingClosureRequest(holder.userId);
    const held = await holdCommissionForClosureRequest(
      holder.userId,
      closureRequest.id,
      CommissionStatus.AVAILABLE,
    );

    await expect(commissionService.release(held.id, staff.userId)).rejects.toMatchObject({
      code: "INVALID_TRANSITION",
    });

    expect(await findCommission(held.id)).toMatchObject({
      heldForClosureRequestId: closureRequest.id,
    });
  });
});
