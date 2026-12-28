import { addDays } from "date-fns/addDays";

import { prisma } from "#db/prisma.js";
import {
  type CrmBillingProvider,
  SubscriptionInvoiceStatus,
  SubscriptionStatus,
} from "#generated/prisma/enums.js";
import { BILLING_MANAGEMENT_PERMISSION_KEYS } from "#modules/crm-access/crm-access.constants.js";
import { crmAccessRepository } from "#modules/crm-access/crm-access.repository.js";
import type { DbClient } from "#types/db.types.js";

import { PAST_DUE_GRACE_DAYS } from "./crm-billing.constants.js";
import type {
  CreateInvoiceInput,
  LapsedSubscription,
  RenewalOrganization,
  SubscriptionInvoiceRecord,
  SubscriptionRecord,
} from "./crm-billing.types.js";
import { toSubscriptionInvoiceRecord } from "./crm-billing.utils.js";

const invoiceRecordSelect = {
  id: true,
  subscriptionId: true,
  plan: true,
  seats: true,
  amount: true,
  status: true,
  periodStart: true,
  periodEnd: true,
  provider: true,
  providerRef: true,
  initiatedAt: true,
  paidAt: true,
  voidedAt: true,
  createdAt: true,
} as const;

export const crmBillingRepository = {
  async findSubscriptionByOrganizationId(
    organizationId: string,
    client: DbClient = prisma,
  ): Promise<SubscriptionRecord | null> {
    return client.subscription.findUnique({ where: { organizationId } });
  },

  async findOrCreateUnpaidSubscription(input: {
    organizationId: string;
    plan: string;
    seats: number;
    unpaidPeriodEnd: Date;
  }): Promise<SubscriptionRecord> {
    await prisma.subscription.createMany({
      data: {
        organizationId: input.organizationId,
        plan: input.plan,
        seats: input.seats,
        status: SubscriptionStatus.TRIALING,
        currentPeriodEnd: input.unpaidPeriodEnd,
      },
      skipDuplicates: true,
    });
    return prisma.subscription.findUniqueOrThrow({
      where: { organizationId: input.organizationId },
    });
  },

  async createInvoice(input: CreateInvoiceInput): Promise<SubscriptionInvoiceRecord> {
    const invoice = await prisma.subscriptionInvoice.create({
      data: {
        subscriptionId: input.subscriptionId,
        plan: input.plan,
        seats: input.seats,
        amount: input.amount,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        status: SubscriptionInvoiceStatus.OPEN,
      },
      select: invoiceRecordSelect,
    });
    return toSubscriptionInvoiceRecord(invoice);
  },

  async findOpenInvoiceForSubscription(
    subscriptionId: string,
  ): Promise<SubscriptionInvoiceRecord | null> {
    const invoice = await prisma.subscriptionInvoice.findFirst({
      where: { subscriptionId, status: SubscriptionInvoiceStatus.OPEN },
      select: invoiceRecordSelect,
    });
    return invoice ? toSubscriptionInvoiceRecord(invoice) : null;
  },

  async refreshOpenInvoice(
    invoiceId: string,
    input: Omit<CreateInvoiceInput, "subscriptionId">,
  ): Promise<SubscriptionInvoiceRecord> {
    const invoice = await prisma.subscriptionInvoice.update({
      where: { id: invoiceId },
      data: {
        plan: input.plan,
        seats: input.seats,
        amount: input.amount,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        provider: null,
        providerRef: null,
        initiatedAt: null,
      },
      select: invoiceRecordSelect,
    });
    return toSubscriptionInvoiceRecord(invoice);
  },

  async markInvoiceInitiatedIfUnchanged(
    { id, plan, seats, amount }: SubscriptionInvoiceRecord,
    provider: CrmBillingProvider,
    providerRef: string | null,
  ): Promise<boolean> {
    const { count } = await prisma.subscriptionInvoice.updateMany({
      where: { id, plan, seats, amount, status: SubscriptionInvoiceStatus.OPEN },
      data: { provider, initiatedAt: new Date(), providerRef },
    });
    return count > 0;
  },

  async findInvoiceForOrganization(
    organizationId: string,
    invoiceId: string,
  ): Promise<SubscriptionInvoiceRecord | null> {
    const invoice = await prisma.subscriptionInvoice.findFirst({
      where: { id: invoiceId, subscription: { organizationId } },
      select: invoiceRecordSelect,
    });
    return invoice ? toSubscriptionInvoiceRecord(invoice) : null;
  },

  async listInvoicesForOrganization(
    organizationId: string,
    params: { cursor?: string; limit: number; includeVoided: boolean },
  ): Promise<SubscriptionInvoiceRecord[]> {
    const invoices = await prisma.subscriptionInvoice.findMany({
      where: {
        subscription: { organizationId },
        ...(params.includeVoided ? {} : { status: { not: SubscriptionInvoiceStatus.VOID } }),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: params.limit + 1,
      ...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
      select: invoiceRecordSelect,
    });
    return invoices.map(toSubscriptionInvoiceRecord);
  },

  async settleInvoiceAsPaid(
    invoiceId: string,
    rawResponse: unknown,
    period: { plan: string; seats: number; currentPeriodEnd: Date },
  ): Promise<void> {
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.subscriptionInvoice.updateMany({
        where: { id: invoiceId, status: SubscriptionInvoiceStatus.OPEN },
        data: {
          status: SubscriptionInvoiceStatus.PAID,
          paidAt: new Date(),
          rawResponse: rawResponse as never,
        },
      });
      if (claimed.count === 0) return;

      const invoice = await tx.subscriptionInvoice.findUniqueOrThrow({
        where: { id: invoiceId },
        select: { subscriptionId: true },
      });

      await tx.subscription.update({
        where: { id: invoice.subscriptionId },
        data: {
          status: SubscriptionStatus.ACTIVE,
          plan: period.plan,
          seats: period.seats,
          currentPeriodEnd: period.currentPeriodEnd,
          cancelAtPeriodEnd: false,
        },
      });
    });
  },

  async voidInvoice(invoiceId: string, rawResponse: unknown): Promise<void> {
    await prisma.subscriptionInvoice.updateMany({
      where: { id: invoiceId, status: SubscriptionInvoiceStatus.OPEN },
      data: {
        status: SubscriptionInvoiceStatus.VOID,
        voidedAt: new Date(),
        rawResponse: rawResponse as never,
      },
    });
  },

  async setCancelAtPeriodEnd(organizationId: string, cancelAtPeriodEnd: boolean): Promise<void> {
    await prisma.subscription.update({
      where: { organizationId },
      data: { cancelAtPeriodEnd },
    });
  },

  async countActiveMemberships(organizationId: string, client: DbClient = prisma): Promise<number> {
    return client.membership.count({ where: { organizationId, status: "ACTIVE" } });
  },

  async findSubscriptionsDueForRenewal(
    dueBefore: Date,
  ): Promise<(SubscriptionRecord & { organization: RenewalOrganization })[]> {
    return prisma.subscription.findMany({
      where: {
        status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.PAST_DUE] },
        cancelAtPeriodEnd: false,
        currentPeriodEnd: { lte: dueBefore },
        invoices: { none: { status: SubscriptionInvoiceStatus.OPEN } },
      },
      include: {
        organization: {
          select: { id: true, name: true, subdomain: true, isPlatformOrg: true },
        },
      },
    });
  },

  async findInvoicesToReconcile(
    initiatedBefore: Date,
    initiatedAfter: Date,
  ): Promise<SubscriptionInvoiceRecord[]> {
    const invoices = await prisma.subscriptionInvoice.findMany({
      where: {
        status: SubscriptionInvoiceStatus.OPEN,
        provider: { not: null },
        initiatedAt: { lte: initiatedBefore, gte: initiatedAfter },
      },
      select: invoiceRecordSelect,
    });
    return invoices.map(toSubscriptionInvoiceRecord);
  },

  async findExpiredOpenInvoices(initiatedBefore: Date): Promise<SubscriptionInvoiceRecord[]> {
    const invoices = await prisma.subscriptionInvoice.findMany({
      where: {
        status: SubscriptionInvoiceStatus.OPEN,
        initiatedAt: { lte: initiatedBefore },
      },
      select: invoiceRecordSelect,
    });
    return invoices.map(toSubscriptionInvoiceRecord);
  },

  async markEndedSubscriptionsPastDue(): Promise<LapsedSubscription[]> {
    return prisma.subscription.updateManyAndReturn({
      where: {
        status: SubscriptionStatus.ACTIVE,
        cancelAtPeriodEnd: false,
        currentPeriodEnd: { lte: new Date() },
      },
      data: { status: SubscriptionStatus.PAST_DUE },
      select: { id: true, organizationId: true },
    });
  },

  async findOrganizationBillingRecipientEmails(organizationId: string): Promise<string[]> {
    const organization = await crmAccessRepository.findOrganizationById(organizationId);
    if (!organization) return [];

    const billingManagerIds = await crmAccessRepository.findActiveMemberUserIdsHoldingAnyPermission(
      organization,
      BILLING_MANAGEMENT_PERMISSION_KEYS,
    );
    const billingManagers = await prisma.user.findMany({
      where: { id: { in: billingManagerIds } },
      select: { email: true },
    });
    return billingManagers.map(({ email }) => email);
  },

  async cancelLapsedSubscriptions(): Promise<LapsedSubscription[]> {
    const now = new Date();
    const graceCutoff = addDays(now, -PAST_DUE_GRACE_DAYS);
    return prisma.$transaction(async (tx) => {
      const canceledSubscriptions = await tx.subscription.updateManyAndReturn({
        where: {
          OR: [
            { status: SubscriptionStatus.PAST_DUE, currentPeriodEnd: { lte: graceCutoff } },
            {
              status: SubscriptionStatus.ACTIVE,
              cancelAtPeriodEnd: true,
              currentPeriodEnd: { lte: now },
            },
          ],
        },
        data: { status: SubscriptionStatus.CANCELED },
        select: { id: true, organizationId: true },
      });
      await tx.subscriptionInvoice.updateMany({
        where: {
          subscriptionId: { in: canceledSubscriptions.map(({ id }) => id) },
          status: SubscriptionInvoiceStatus.OPEN,
          provider: null,
        },
        data: { status: SubscriptionInvoiceStatus.VOID, voidedAt: now },
      });
      return canceledSubscriptions;
    });
  },
};
