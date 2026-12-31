import { formatRupees } from "@outfiqe/utils";
import { addDays } from "date-fns/addDays";
import { addMonths } from "date-fns/addMonths";

import { env } from "#config/env.config.js";
import { crmSubscriptionRenewalDueTemplate } from "#email-templates/crm.templates.js";
import { DomainEvents, eventBus } from "#events/event-bus.js";
import { SubscriptionStatus } from "#generated/prisma/enums.js";
import { sendEmail } from "#lib/email.utils.js";
import logger from "#lib/winston.utils.js";
import { buildOrganizationAdminUrl } from "#modules/crm-access/crm-access.utils.js";
import { describeError } from "#redis/redis.utils.js";

import {
  BILLING_PERIOD_MONTHS,
  INVOICE_EXPIRE_AFTER_MS,
  INVOICE_RECONCILE_AFTER_MS,
  RENEWAL_LOOKAHEAD_DAYS,
} from "./crm-billing.constants.js";
import { crmBillingRepository } from "./crm-billing.repository.js";
import { crmBillingService } from "./crm-billing.service.js";
import type { LapsedSubscription, RenewalOrganization } from "./crm-billing.types.js";
import { calculateInvoiceAmount, getPlanDefinition } from "./crm-billing.utils.js";

const BILLING_PAGE_PATH = "/crm/billing";

const notifyBillingContacts = async (
  organization: RenewalOrganization,
  amount: number,
): Promise<void> => {
  const recipientEmails = await crmBillingRepository.findOrganizationBillingRecipientEmails(
    organization.id,
  );
  if (recipientEmails.length === 0) return;

  const billingUrl = buildOrganizationAdminUrl(
    organization,
    BILLING_PAGE_PATH,
    env.ADMIN_URL,
    env.TENANT_BASE_DOMAIN,
  );
  const { subject, html } = crmSubscriptionRenewalDueTemplate(
    organization.name,
    amount,
    billingUrl,
  );

  await Promise.all(
    recipientEmails.map((email) =>
      sendEmail({
        to: email,
        subject,
        body: `Renew the ${organization.name} CRM subscription (${formatRupees(amount)}): ${billingUrl}`,
        html,
      }),
    ),
  );
};

type DueSubscription = Awaited<
  ReturnType<typeof crmBillingRepository.findSubscriptionsDueForRenewal>
>[number];

const openRenewalInvoice = async (subscription: DueSubscription, amount: number): Promise<void> => {
  const periodStart = subscription.currentPeriodEnd;
  const periodEnd = addMonths(periodStart, BILLING_PERIOD_MONTHS);

  const invoice = await crmBillingRepository.createInvoice({
    subscriptionId: subscription.id,
    plan: subscription.plan,
    seats: subscription.seats,
    amount,
    periodStart,
    periodEnd,
  });

  await notifyBillingContacts(subscription.organization, amount);
  await eventBus.publish(DomainEvents.CRM_INVOICE_OPENED, {
    organizationId: subscription.organization.id,
    invoiceId: invoice.id,
    amount,
  });
};

const announceLapsedSubscriptions = async (
  lapsedSubscriptions: LapsedSubscription[],
  status: typeof SubscriptionStatus.PAST_DUE | typeof SubscriptionStatus.CANCELED,
): Promise<void> => {
  for (const { id, organizationId } of lapsedSubscriptions) {
    try {
      await eventBus.publish(DomainEvents.CRM_SUBSCRIPTION_LAPSED, {
        organizationId,
        subscriptionId: id,
        status,
      });
    } catch (error) {
      logger.error(`CRM subscription ${id} lapse was not announced: ${describeError(error)}`);
    }
  }
};

export const runCrmSubscriptionRenewalSweep = async (): Promise<{
  invoicesOpened: number;
  markedPastDue: number;
  canceled: number;
}> => {
  const dueBefore = addDays(new Date(), RENEWAL_LOOKAHEAD_DAYS);
  const subscriptionsDue = await crmBillingRepository.findSubscriptionsDueForRenewal(dueBefore);

  let invoicesOpened = 0;

  for (const subscription of subscriptionsDue) {
    const plan = getPlanDefinition(subscription.plan);
    if (!plan) {
      logger.error(`CRM renewal skipped — unknown plan "${subscription.plan}"`);
      continue;
    }

    const amount = calculateInvoiceAmount(plan.id, subscription.seats);

    try {
      await openRenewalInvoice(subscription, amount);
      invoicesOpened += 1;
    } catch (error) {
      logger.error(
        `CRM renewal failed for subscription ${subscription.id}: ${describeError(error)}`,
      );
    }
  }

  const pastDueSubscriptions = await crmBillingRepository.markEndedSubscriptionsPastDue();
  await announceLapsedSubscriptions(pastDueSubscriptions, SubscriptionStatus.PAST_DUE);

  const canceledSubscriptions = await crmBillingRepository.cancelLapsedSubscriptions();
  await announceLapsedSubscriptions(canceledSubscriptions, SubscriptionStatus.CANCELED);

  return {
    invoicesOpened,
    markedPastDue: pastDueSubscriptions.length,
    canceled: canceledSubscriptions.length,
  };
};

export const runCrmBillingReconciliationSweep = async (): Promise<{
  checked: number;
  settled: number;
  expired: number;
}> => {
  const now = Date.now();
  const reconcileBefore = new Date(now - INVOICE_RECONCILE_AFTER_MS);
  const expireBefore = new Date(now - INVOICE_EXPIRE_AFTER_MS);

  const invoicesToCheck = await crmBillingRepository.findInvoicesToReconcile(
    reconcileBefore,
    expireBefore,
  );

  let settled = 0;
  for (const invoice of invoicesToCheck) {
    try {
      const status = await crmBillingService.reconcileOpenInvoice(invoice);
      if (status === "COMPLETE") settled += 1;
    } catch (error) {
      logger.error(`CRM invoice reconciliation failed for ${invoice.id}: ${describeError(error)}`);
    }
  }

  const expiredInvoices = await crmBillingRepository.findExpiredOpenInvoices(expireBefore);
  for (const invoice of expiredInvoices) {
    await crmBillingRepository.voidInvoice(invoice.id, { expired: true });
  }

  return { checked: invoicesToCheck.length, settled, expired: expiredInvoices.length };
};
