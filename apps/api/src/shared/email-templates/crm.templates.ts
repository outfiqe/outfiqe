import { formatRupees } from "@outfiqe/utils";

import {
  emailButtonHtml,
  emailEyebrow,
  emailHeading,
  emailLede,
  emailMetaTable,
  emailMuted,
  emailStatusPill,
  renderEmailLayout,
} from "./layout.js";

export const crmOrganizationInviteTemplate = (
  roleName: string,
  inviteUrl: string,
): { subject: string; html: string } => ({
  subject: "You've been invited to the Outfiqe CRM",
  html: renderEmailLayout({
    preheader: "You've been invited to the Outfiqe CRM.",
    bodyHtml: `
      ${emailEyebrow("CRM invite")}
      ${emailHeading("You're invited")}
      ${emailLede(`You've been granted "${roleName}" access to the Outfiqe CRM. This link expires in 7 days.`)}
      ${emailButtonHtml("Accept invite", inviteUrl)}
    `,
  }),
});

const toNewSetupLede = (organizationName: string): string =>
  `Outfiqe has set up a CRM for "${organizationName}". Open it and accept to become its owner.`;

const toTransferLede = (organizationName: string): string =>
  `The current owner of "${organizationName}" wants to make you its owner on the Outfiqe CRM. Sign in and open the CRM to accept or decline.`;

export const crmOwnershipTransferRequestTemplate = (
  organizationName: string,
  crmUrl: string,
  isNewSetup: boolean,
): { subject: string; html: string } => ({
  subject: isNewSetup
    ? `Your Outfiqe CRM for ${organizationName} is ready`
    : `You've been asked to become the owner of ${organizationName}`,
  html: renderEmailLayout({
    preheader: `You've been asked to become the owner of ${organizationName} on the Outfiqe CRM.`,
    bodyHtml: `
      ${emailEyebrow("CRM")}
      ${emailHeading(isNewSetup ? "Your CRM is ready" : "Ownership transfer requested")}
      ${emailLede(isNewSetup ? toNewSetupLede(organizationName) : toTransferLede(organizationName))}
      ${emailButtonHtml("Open CRM", crmUrl)}
    `,
  }),
});

export const crmSubscriptionRenewalDueTemplate = (
  organizationName: string,
  amount: number,
  billingUrl: string,
): { subject: string; html: string } => ({
  subject: `Your ${organizationName} CRM subscription is due for renewal`,
  html: renderEmailLayout({
    preheader: `Renew the ${organizationName} CRM subscription to keep advanced features.`,
    bodyHtml: `
      ${emailStatusPill("Renewal due", "neutral")}
      ${emailHeading("Renewal due")}
      ${emailLede("Renew to keep pipeline, deals, tickets and reporting available for your team.")}
      ${emailMetaTable([
        { label: "Organization", value: organizationName },
        { label: "Amount due", value: formatRupees(amount) },
      ])}
      ${emailButtonHtml("Review billing", billingUrl)}
    `,
  }),
});

export const crmTrialGrantedTemplate = ({
  organizationName,
  trialDays,
  endsOnLabel,
  staffSeats,
  crmUrl,
}: {
  organizationName: string;
  trialDays: number;
  endsOnLabel: string;
  staffSeats: number;
  crmUrl: string;
}): { subject: string; html: string } => ({
  subject: `${organizationName} has a free ${trialDays}-day trial of Outfiqe CRM premium`,
  html: renderEmailLayout({
    preheader: `Your free trial of the Outfiqe CRM premium features ends on ${endsOnLabel}.`,
    bodyHtml: `
      ${emailStatusPill("Free trial", "success")}
      ${emailHeading("Your free trial has started")}
      ${emailLede("Outfiqe has given your brand a free trial of the CRM premium features: pipeline, deals, tickets and reporting.")}
      ${emailMetaTable([
        { label: "Workspace", value: organizationName },
        { label: "Trial length", value: `${trialDays} ${trialDays === 1 ? "day" : "days"}` },
        { label: "Ends on", value: endsOnLabel },
        { label: "Staff seats", value: staffSeats.toLocaleString() },
      ])}
      ${emailMuted("When the trial ends your workspace goes back to the free tier: you plus one staff member. Staff beyond that are paused, never deleted, and you can choose who to bring back.")}
      ${emailButtonHtml("Open your CRM", crmUrl)}
    `,
  }),
});

export const crmTrialStaffPausedTemplate = ({
  organizationName,
  pausedMemberNames,
  revokedInviteCount,
  billingUrl,
}: {
  organizationName: string;
  pausedMemberNames: string[];
  revokedInviteCount: number;
  billingUrl: string;
}): { subject: string; html: string } => ({
  subject: `Your ${organizationName} free trial has ended`,
  html: renderEmailLayout({
    preheader: `Some staff on ${organizationName} were paused when the free trial ended.`,
    bodyHtml: `
      ${emailStatusPill("Trial ended", "neutral")}
      ${emailHeading("Your free trial has ended")}
      ${emailLede("Your workspace is back on the free tier: you plus one staff member. These staff were paused. Nothing was deleted, and you can bring back anyone from the members page.")}
      ${emailMetaTable([
        { label: "Workspace", value: organizationName },
        { label: "Paused staff", value: pausedMemberNames.join(", ") },
        ...(revokedInviteCount > 0
          ? [{ label: "Invites cancelled", value: revokedInviteCount.toLocaleString() }]
          : []),
      ])}
      ${emailMuted("To keep your whole team and the premium features, choose a plan.")}
      ${emailButtonHtml("Choose a plan", billingUrl)}
    `,
  }),
});
