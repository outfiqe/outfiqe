import { randomUUID } from "node:crypto";

import { addDays } from "date-fns/addDays";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "#db/prisma.js";
import { eventBus } from "#events/event-bus.js";
import { seedTenantOrganization } from "#test/integration/crm-fixtures.js";

import {
  runCrmBillingReconciliationSweep,
  runCrmSubscriptionRenewalSweep,
} from "./crm-billing.jobs.js";

const esewaVerify = vi.hoisted(() => vi.fn());

vi.mock("#modules/payments/providers/esewa.provider.js", () => ({
  esewaProvider: { initiate: vi.fn(), verify: esewaVerify },
}));
vi.mock("#modules/payments/providers/khalti.provider.js", () => ({
  khaltiProvider: { initiate: vi.fn(), verify: vi.fn() },
  extractKhaltiTransactionId: () => null,
}));

const createActiveSubscription = async (currentPeriodEnd: Date) => {
  const { organization, adminRole } = await seedTenantOrganization();
  const staff = await prisma.user.create({
    data: {
      email: `renewal-${randomUUID()}@outfiqe.test`,
      name: "Renewal Owner",
      handle: `renewal-${randomUUID().slice(0, 8)}`,
      phone: `98${randomUUID().replace(/\D/g, "1").slice(0, 8)}`,
      passwordHash: "not-used-in-tests",
      role: "ADMIN",
    },
  });
  const membership = await prisma.membership.create({
    data: {
      organizationId: organization.id,
      userId: staff.id,
      roleId: adminRole.id,
      status: "ACTIVE",
    },
  });
  await prisma.organization.update({
    where: { id: organization.id },
    data: { superAdminMembershipId: membership.id },
  });

  const subscription = await prisma.subscription.create({
    data: {
      organizationId: organization.id,
      plan: "starter",
      status: "ACTIVE",
      seats: 3,
      currentPeriodEnd,
    },
  });

  return { organization, subscription };
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("runCrmSubscriptionRenewalSweep", () => {
  it("opens a renewal invoice for a subscription inside the lookahead window", async () => {
    const { subscription } = await createActiveSubscription(addDays(new Date(), 2));

    const result = await runCrmSubscriptionRenewalSweep();

    expect(result.invoicesOpened).toBeGreaterThanOrEqual(1);
    const invoice = await prisma.subscriptionInvoice.findFirstOrThrow({
      where: { subscriptionId: subscription.id, status: "OPEN" },
    });
    expect(invoice.amount).toBe(2700);
    expect(invoice.provider).toBeNull();
  });

  it("announces the renewal invoice so billing managers are notified", async () => {
    const { organization, subscription } = await createActiveSubscription(addDays(new Date(), 2));
    const publishSpy = vi.spyOn(eventBus, "publish").mockResolvedValue(undefined);

    await runCrmSubscriptionRenewalSweep();

    const invoice = await prisma.subscriptionInvoice.findFirstOrThrow({
      where: { subscriptionId: subscription.id, status: "OPEN" },
    });
    expect(publishSpy).toHaveBeenCalledWith("crm.invoice.opened", {
      organizationId: organization.id,
      invoiceId: invoice.id,
      amount: 2700,
    });
    publishSpy.mockRestore();
  });

  it("announces a subscription going past due and then being canceled", async () => {
    const { organization, subscription } = await createActiveSubscription(addDays(new Date(), -1));
    const publishSpy = vi.spyOn(eventBus, "publish").mockResolvedValue(undefined);

    await runCrmSubscriptionRenewalSweep();
    expect(publishSpy).toHaveBeenCalledWith("crm.subscription.lapsed", {
      organizationId: organization.id,
      subscriptionId: subscription.id,
      status: "PAST_DUE",
    });

    await prisma.subscription.update({
      where: { id: subscription.id },
      data: { currentPeriodEnd: addDays(new Date(), -30) },
    });
    await prisma.subscriptionInvoice.updateMany({
      where: { subscriptionId: subscription.id },
      data: { status: "VOID" },
    });

    await runCrmSubscriptionRenewalSweep();
    expect(publishSpy).toHaveBeenCalledWith("crm.subscription.lapsed", {
      organizationId: organization.id,
      subscriptionId: subscription.id,
      status: "CANCELED",
    });
    publishSpy.mockRestore();
  });

  it("moves a lapsed subscription to PAST_DUE and cancels it past the grace window", async () => {
    const lapsed = await createActiveSubscription(addDays(new Date(), -1));
    await runCrmSubscriptionRenewalSweep();
    const afterFirst = await prisma.subscription.findUniqueOrThrow({
      where: { id: lapsed.subscription.id },
    });
    expect(afterFirst.status).toBe("PAST_DUE");

    await prisma.subscription.update({
      where: { id: lapsed.subscription.id },
      data: { currentPeriodEnd: addDays(new Date(), -30) },
    });
    await prisma.subscriptionInvoice.updateMany({
      where: { subscriptionId: lapsed.subscription.id },
      data: { status: "VOID" },
    });

    await runCrmSubscriptionRenewalSweep();
    const afterGrace = await prisma.subscription.findUniqueOrThrow({
      where: { id: lapsed.subscription.id },
    });
    expect(afterGrace.status).toBe("CANCELED");
  });
});

describe("subscriptions that reach the end of their paid period", () => {
  const readStatus = async (subscriptionId: string) => {
    const { status } = await prisma.subscription.findUniqueOrThrow({
      where: { id: subscriptionId },
    });
    return status;
  };

  const endPeriod = (subscriptionId: string, daysAgo: number) =>
    prisma.subscription.update({
      where: { id: subscriptionId },
      data: { currentPeriodEnd: addDays(new Date(), -daysAgo) },
    });

  it("marks a subscription past due even though its renewal invoice was opened early", async () => {
    const { subscription } = await createActiveSubscription(addDays(new Date(), 2));
    await runCrmSubscriptionRenewalSweep();
    expect(await readStatus(subscription.id)).toBe("ACTIVE");

    await endPeriod(subscription.id, 1);
    await runCrmSubscriptionRenewalSweep();

    expect(await readStatus(subscription.id)).toBe("PAST_DUE");
    const invoices = await prisma.subscriptionInvoice.findMany({
      where: { subscriptionId: subscription.id },
    });
    expect(invoices).toHaveLength(1);
  });

  it("cancels a subscription the owner chose not to renew, without a renewal invoice", async () => {
    const { subscription } = await createActiveSubscription(addDays(new Date(), 2));
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: { cancelAtPeriodEnd: true },
    });
    await runCrmSubscriptionRenewalSweep();
    expect(await readStatus(subscription.id)).toBe("ACTIVE");

    await endPeriod(subscription.id, 1);
    await runCrmSubscriptionRenewalSweep();

    expect(await readStatus(subscription.id)).toBe("CANCELED");
    const invoiceCount = await prisma.subscriptionInvoice.count({
      where: { subscriptionId: subscription.id },
    });
    expect(invoiceCount).toBe(0);
  });

  it("voids the unpaid renewal invoice once the grace window has passed", async () => {
    const { subscription } = await createActiveSubscription(addDays(new Date(), 2));
    await runCrmSubscriptionRenewalSweep();

    await endPeriod(subscription.id, 30);
    await runCrmSubscriptionRenewalSweep();

    expect(await readStatus(subscription.id)).toBe("CANCELED");
    const invoice = await prisma.subscriptionInvoice.findFirstOrThrow({
      where: { subscriptionId: subscription.id },
    });
    expect(invoice.status).toBe("VOID");
  });
});

describe("runCrmBillingReconciliationSweep", () => {
  it("settles an invoice the provider now confirms as paid", async () => {
    const { organization, subscription } = await createActiveSubscription(addDays(new Date(), 20));
    const periodEnd = addDays(new Date(), 45);
    const pendingInvoice = await prisma.subscriptionInvoice.create({
      data: {
        subscriptionId: subscription.id,
        plan: "starter",
        seats: 3,
        amount: 2700,
        status: "OPEN",
        periodStart: new Date(),
        periodEnd,
        provider: "ESEWA",
        initiatedAt: new Date(Date.now() - 10 * 60 * 1000),
      },
    });
    esewaVerify.mockResolvedValue({ status: "COMPLETE", rawResponse: { status: "COMPLETE" } });

    const result = await runCrmBillingReconciliationSweep();

    expect(result.settled).toBeGreaterThanOrEqual(1);
    const invoice = await prisma.subscriptionInvoice.findUniqueOrThrow({
      where: { id: pendingInvoice.id },
    });
    expect(invoice.status).toBe("PAID");
    const activated = await prisma.subscription.findUniqueOrThrow({
      where: { organizationId: organization.id },
    });
    expect(activated.status).toBe("ACTIVE");
    expect(activated.currentPeriodEnd.getTime()).toBe(periodEnd.getTime());
  });

  it("voids an open invoice that has been initiated for longer than the expiry window", async () => {
    const { subscription } = await createActiveSubscription(addDays(new Date(), 20));
    const staleInvoice = await prisma.subscriptionInvoice.create({
      data: {
        subscriptionId: subscription.id,
        plan: "starter",
        seats: 3,
        amount: 2700,
        status: "OPEN",
        periodStart: new Date(),
        periodEnd: addDays(new Date(), 30),
        provider: "ESEWA",
        initiatedAt: addDays(new Date(), -1),
      },
    });

    const result = await runCrmBillingReconciliationSweep();

    expect(result.expired).toBeGreaterThanOrEqual(1);
    const invoice = await prisma.subscriptionInvoice.findUniqueOrThrow({
      where: { id: staleInvoice.id },
    });
    expect(invoice.status).toBe("VOID");
  });
});
