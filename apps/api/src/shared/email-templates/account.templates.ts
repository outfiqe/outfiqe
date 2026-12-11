import {
  emailButtonHtml,
  emailDivider,
  emailEyebrow,
  emailHeading,
  emailLede,
  emailMetaTable,
  emailMuted,
  emailSecurityNote,
  emailStatusPill,
  emailText,
  paragraphsHtml,
  renderEmailLayout,
} from "./layout.js";

export const verifyEmailTemplate = (url: string): { subject: string; html: string } => ({
  subject: "Verify your Outfiqe account",
  html: renderEmailLayout({
    preheader: "Verify your email to start using Outfiqe.",
    bodyHtml: `
      ${emailEyebrow("Account")}
      ${emailHeading("Welcome to Outfiqe")}
      ${emailLede("Confirm this is your email address to finish setting up your account.")}
      ${emailButtonHtml("Verify email", url)}
      ${emailSecurityNote("If you didn't create an Outfiqe account, you can safely ignore this email.")}
    `,
  }),
});

export const passwordResetTemplate = (url: string): { subject: string; html: string } => ({
  subject: "Reset your Outfiqe password",
  html: renderEmailLayout({
    preheader: "Reset your Outfiqe password.",
    bodyHtml: `
      ${emailEyebrow("Account")}
      ${emailHeading("Reset your password")}
      ${emailLede("This link expires in 1 hour.")}
      ${emailButtonHtml("Reset password", url)}
      ${emailSecurityNote("If you didn't request this, you can safely ignore this email. Your password won't change.")}
    `,
  }),
});

export const accountClosedTemplate = (
  reopenUrl: string,
  reopenWindowDays: number,
): { subject: string; html: string } => ({
  subject: "Your Outfiqe account closure",
  html: renderEmailLayout({
    preheader: `You can reopen your account within ${reopenWindowDays} days.`,
    bodyHtml: `
      ${emailEyebrow("Account")}
      ${emailHeading("Your account is being closed")}
      ${emailLede(`You can reopen it within ${reopenWindowDays} days. After that the closure is permanent.`)}
      ${emailButtonHtml("Reopen my account", reopenUrl)}
      ${emailMuted("Your order and payment records are kept. A new account cannot be registered with the same email.")}
      ${emailSecurityNote("If you can still sign in, the closure did not go through and nothing has changed.")}
    `,
  }),
});

export const accountReopenReminderTemplate = (
  reopenUrl: string,
  lastReopenDate: string,
): { subject: string; html: string } => ({
  subject: "Last chance to reopen your Outfiqe account",
  html: renderEmailLayout({
    preheader: `You can reopen your account until ${lastReopenDate}.`,
    bodyHtml: `
      ${emailEyebrow("Account")}
      ${emailHeading("Your account closure becomes permanent soon")}
      ${emailLede(`You can reopen your account until ${lastReopenDate}. After that the closure is permanent and your personal details are erased.`)}
      ${emailButtonHtml("Reopen my account", reopenUrl)}
      ${emailMuted("If you want your account closed, you don't need to do anything.")}
      ${emailSecurityNote("If you didn't ask to close your account, reopen it and change your password.")}
    `,
  }),
});

export const accountErasureCompleteTemplate = (
  hasOutstandingPayout: boolean,
): { subject: string; html: string } => ({
  subject: "Your Outfiqe account has been erased",
  html: renderEmailLayout({
    preheader: "Your account erasure is complete.",
    bodyHtml: `
      ${emailEyebrow("Account")}
      ${emailHeading("Your account has been erased")}
      ${emailLede("Your personal details have been removed from Outfiqe.")}
      ${emailText("Some records are kept because the law requires it, such as order and payment records. Content that is part of an open report or a legal matter is kept until that is settled.")}
      ${hasOutstandingPayout ? emailText("The payment you are owed from your closed account is still being processed and will continue.") : ""}
    `,
  }),
});

type ClosurePayoutNoticeInput = {
  amount: number;
  accountNumberLast4: string;
};

const closurePayoutRows = ({ amount, accountNumberLast4 }: ClosurePayoutNoticeInput) =>
  emailMetaTable([
    { label: "Amount", value: `Rs. ${amount.toLocaleString()}` },
    { label: "Bank account ending in", value: accountNumberLast4 },
  ]);

export const accountClosurePayoutCreatedTemplate = (
  input: ClosurePayoutNoticeInput,
): { subject: string; html: string } => ({
  subject: "A payout for your closed Outfiqe account is being processed",
  html: renderEmailLayout({
    preheader: "We have started a payout of the balance from your closed account.",
    bodyHtml: `
      ${emailEyebrow("Payout")}
      ${emailHeading("Your payout is being processed")}
      ${emailLede("A payout of the balance from your closed account has been sent for review.")}
      ${closurePayoutRows(input)}
      ${emailMuted("We will email you again when it is paid.")}
    `,
  }),
});

export const accountClosurePayoutPaidTemplate = (
  input: ClosurePayoutNoticeInput,
): { subject: string; html: string } => ({
  subject: "Your Outfiqe payout has been paid",
  html: renderEmailLayout({
    preheader: "The payout from your closed account has been paid.",
    bodyHtml: `
      ${emailEyebrow("Payout")}
      ${emailHeading("Your payout has been paid")}
      ${emailLede("The payout from your closed account has been sent to your bank account.")}
      ${closurePayoutRows(input)}
    `,
  }),
});

type ClosurePayoutRejectedInput = ClosurePayoutNoticeInput & {
  detailsUrl: string | null;
  linkValidityDays: number;
};

export const accountClosurePayoutRejectedTemplate = (
  input: ClosurePayoutRejectedInput,
): { subject: string; html: string } => ({
  subject: "We could not pay out your closed Outfiqe account",
  html: renderEmailLayout({
    preheader: "Your payout could not be completed.",
    bodyHtml: `
      ${emailEyebrow("Payout")}
      ${emailHeading("We could not complete your payout")}
      ${emailLede("The payout from your closed account was not sent to the bank account we have on file.")}
      ${closurePayoutRows(input)}
      ${
        input.detailsUrl
          ? `${emailText(`Send us new bank details and we will check them before paying. This link works once and expires in ${input.linkValidityDays} days.`)}
      ${emailButtonHtml("Send new bank details", input.detailsUrl)}`
          : emailText("Our team will contact you about new bank details.")
      }
    `,
  }),
});

export const accountClosurePayoutDetailsLinkTemplate = (
  detailsUrl: string,
  linkValidityDays: number,
): { subject: string; html: string } => ({
  subject: "Send new bank details for your Outfiqe payout",
  html: renderEmailLayout({
    preheader: "Send the bank details we should use for your payout.",
    bodyHtml: `
      ${emailEyebrow("Payout")}
      ${emailHeading("Send new bank details")}
      ${emailLede(`We need new bank details to pay out the balance from your closed account. This link works once and expires in ${linkValidityDays} days.`)}
      ${emailButtonHtml("Send new bank details", detailsUrl)}
      ${emailSecurityNote("We check new details before paying. Never share this link.")}
    `,
  }),
});

export const creatorApprovedTemplate = (): { subject: string; html: string } => ({
  subject: "You're an approved Outfiqe muse",
  html: renderEmailLayout({
    preheader: "You're approved as an Outfiqe muse.",
    bodyHtml: `
      ${emailStatusPill("Approved", "success")}
      ${emailHeading("You're in")}
      ${emailLede("Your muse account is approved. You can now drop fits and tag products.")}
    `,
  }),
});

export const creatorRejectedTemplate = (): { subject: string; html: string } => ({
  subject: "About your Outfiqe muse application",
  html: renderEmailLayout({
    preheader: "An update on your muse application.",
    bodyHtml: `
      ${emailHeading("Not quite a fit right now")}
      ${emailLede("Your muse application isn't a fit at the moment. You're welcome to apply again later.")}
    `,
  }),
});

export const riderInviteTemplate = (
  name: string,
  inviteUrl: string,
): { subject: string; html: string } => ({
  subject: "You've been invited to ride with Outfiqe",
  html: renderEmailLayout({
    preheader: "Set up your Outfiqe rider account.",
    bodyHtml: `
      ${emailEyebrow("Rider invite")}
      ${emailHeading(`Hi ${name}`)}
      ${emailLede("You've been invited to collect orders for Outfiqe. Set up your account on your phone. This link expires in 7 days.")}
      ${emailButtonHtml("Set up your rider account", inviteUrl)}
    `,
  }),
});

export const adminInviteTemplate = (
  name: string,
  inviteUrl: string,
): { subject: string; html: string } => ({
  subject: "You've been invited to administer Outfiqe",
  html: renderEmailLayout({
    preheader: "You've been invited as an Outfiqe admin.",
    bodyHtml: `
      ${emailEyebrow("Admin invite")}
      ${emailHeading(`Hi ${name}`)}
      ${emailLede("You've been invited to the Outfiqe admin panel. This link expires in 7 days.")}
      ${emailButtonHtml("Set up your admin account", inviteUrl)}
    `,
  }),
});

type AccountSuspendedInput = {
  reason: string;
  expiresAtLabel: string | null;
  supportUrl: string;
};

export const accountSuspendedTemplate = (
  input: AccountSuspendedInput,
): { subject: string; html: string } => ({
  subject: "Your Outfiqe account has been suspended",
  html: renderEmailLayout({
    preheader: "Your account has been temporarily suspended.",
    bodyHtml: `
      ${emailStatusPill("Suspended", "destructive")}
      ${emailHeading("Your account has been suspended")}
      ${emailLede(
        input.expiresAtLabel
          ? `This is temporary and lifts automatically on ${input.expiresAtLabel}.`
          : "This suspension has no set end date.",
      )}
      ${paragraphsHtml(input.reason)}
      ${emailDivider()}
      ${emailText("If you think this is a mistake, you can reach our support team.")}
      ${emailButtonHtml("Contact support", input.supportUrl)}
    `,
  }),
});

type AccountBannedInput = {
  reason: string;
  supportUrl: string;
};

export const accountBannedTemplate = (
  input: AccountBannedInput,
): { subject: string; html: string } => ({
  subject: "Your Outfiqe account has been banned",
  html: renderEmailLayout({
    preheader: "Your account has been banned.",
    bodyHtml: `
      ${emailStatusPill("Banned", "destructive")}
      ${emailHeading("Your account has been banned")}
      ${paragraphsHtml(input.reason)}
      ${emailDivider()}
      ${emailText("If you think this is a mistake, you can reach our support team.")}
      ${emailButtonHtml("Contact support", input.supportUrl)}
    `,
  }),
});

export const accountRestoredTemplate = (): { subject: string; html: string } => ({
  subject: "Your Outfiqe account is active again",
  html: renderEmailLayout({
    preheader: "Your account access has been restored.",
    bodyHtml: `
      ${emailStatusPill("Restored", "success")}
      ${emailHeading("Welcome back")}
      ${emailLede("Your account is active again and everything is back to normal.")}
    `,
  }),
});
