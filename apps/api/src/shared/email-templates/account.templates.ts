import {
  emailButtonHtml,
  emailDivider,
  emailEyebrow,
  emailHeading,
  emailInfoPanel,
  emailLede,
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

export const accountClosureCodeTemplate = (
  code: string,
  validForMinutes: number,
): { subject: string; html: string } => ({
  subject: "Your Outfiqe account closure code",
  html: renderEmailLayout({
    preheader: `Your account closure code is ${code}.`,
    bodyHtml: `
      ${emailEyebrow("Account")}
      ${emailHeading("Your account closure code")}
      ${emailLede(`Enter this code to confirm you want to close your account. It expires in ${validForMinutes} minutes.`)}
      ${emailInfoPanel(emailHeading(code))}
      ${emailSecurityNote("If you didn't ask to close your account, don't share this code. Change your password now.")}
    `,
  }),
});

export const accountClosedTemplate = (
  reopenUrl: string,
  lastReopenDate: string,
): { subject: string; html: string } => ({
  subject: "Your Outfiqe account is scheduled for deletion",
  html: renderEmailLayout({
    preheader: `Your account will be permanently deleted on ${lastReopenDate}.`,
    bodyHtml: `
      ${emailEyebrow("Account")}
      ${emailHeading("Your account is scheduled for deletion")}
      ${emailLede(`Your account will be permanently deleted on ${lastReopenDate}. Changed your mind? Reopen it before then.`)}
      ${emailButtonHtml("Reopen my account", reopenUrl)}
      ${emailMuted("Your order and payment records are kept. A new account cannot be registered with the same email.")}
      ${emailSecurityNote("If you can still sign in, the closure did not go through and nothing has changed.")}
    `,
  }),
});

export const accountClosureRequestReceivedTemplate = (
  settingsUrl: string,
): { subject: string; html: string } => ({
  subject: "We've received your request to close your Outfiqe account",
  html: renderEmailLayout({
    preheader: "We'll review your request and email you when it's done.",
    bodyHtml: `
      ${emailEyebrow("Account")}
      ${emailHeading("We've received your request to close your account")}
      ${emailLede("Our team will review it and email you when it's done. Until then your account stays open.")}
      ${emailButtonHtml("Review my request", settingsUrl)}
      ${emailMuted("Changed your mind? You can withdraw the request from your account settings while it's pending.")}
      ${emailSecurityNote("If you didn't ask to close your account, withdraw the request and change your password.")}
    `,
  }),
});

export const accountClosureRequestDeclinedTemplate = (
  staffNote: string | null,
): { subject: string; html: string } => ({
  subject: "Your Outfiqe account closure request was not completed",
  html: renderEmailLayout({
    preheader: "Your account is still open.",
    bodyHtml: `
      ${emailEyebrow("Account")}
      ${emailHeading("Your account closure request was not completed")}
      ${emailLede("Your account is still open and nothing has changed.")}
      ${staffNote ? emailText(`Note from our team: ${staffNote}`) : ""}
      ${emailMuted("If you still want to close your account, you can send a new request from your account settings.")}
    `,
  }),
});

export const accountReopenedTemplate = (signInUrl: string): { subject: string; html: string } => ({
  subject: "Your Outfiqe account was reopened",
  html: renderEmailLayout({
    preheader: "Your account is open again.",
    bodyHtml: `
      ${emailEyebrow("Account")}
      ${emailHeading("Your account was reopened")}
      ${emailLede("Welcome back. Your account is open again and nothing was deleted.")}
      ${emailButtonHtml("Sign in", signInUrl)}
      ${emailSecurityNote("If you didn't do this, change your password now.")}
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

export const accountErasureCompleteTemplate = (): { subject: string; html: string } => ({
  subject: "Your Outfiqe account has been erased",
  html: renderEmailLayout({
    preheader: "Your account erasure is complete.",
    bodyHtml: `
      ${emailEyebrow("Account")}
      ${emailHeading("Your account has been erased")}
      ${emailLede("Your personal details have been removed from Outfiqe.")}
      ${emailText("Some records are kept because the law requires it, such as order and payment records. Content that is part of an open report or a legal matter is kept until that is settled.")}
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

export const museApplicationReceivedTemplate = (): { subject: string; html: string } => ({
  subject: "We received your Outfiqe muse application",
  html: renderEmailLayout({
    preheader: "Your muse application is in. We'll review it soon.",
    bodyHtml: `
      ${emailEyebrow("Muse application")}
      ${emailHeading("We've got your application")}
      ${emailLede("Thanks for applying to become an Outfiqe muse. Our team will review it and email you once there's an update. You can also follow it from your account.")}
    `,
  }),
});

export const museApplicationRejectedTemplate = (input: {
  reason: string;
  reapplyDateLabel: string;
}): { subject: string; html: string } => ({
  subject: "About your Outfiqe muse application",
  html: renderEmailLayout({
    preheader: "An update on your muse application.",
    bodyHtml: `
      ${emailHeading("Not quite a fit right now")}
      ${emailLede("We reviewed your muse application and it isn't a fit at the moment.")}
      ${paragraphsHtml(input.reason)}
      ${emailText(`You're welcome to apply again from ${input.reapplyDateLabel}.`)}
    `,
  }),
});

export const museApplicationMoreInfoTemplate = (input: {
  message: string;
  applicationUrl: string;
}): { subject: string; html: string } => ({
  subject: "We need a little more for your Outfiqe muse application",
  html: renderEmailLayout({
    preheader: "Our team has a question about your muse application.",
    bodyHtml: `
      ${emailHeading("A little more information, please")}
      ${emailLede("Our team reviewed your muse application and needs a bit more from you before deciding.")}
      ${paragraphsHtml(input.message)}
      ${emailButtonHtml("Update your application", input.applicationUrl)}
    `,
  }),
});

export const museApplicationInviteTemplate = (input: {
  applicationUrl: string;
  note: string | null;
}): { subject: string; html: string } => ({
  subject: "You're invited to apply as an Outfiqe muse",
  html: renderEmailLayout({
    preheader: "Our team would love to have you as a muse.",
    bodyHtml: `
      ${emailHeading("You're invited to apply")}
      ${emailLede("Our team noticed your looks and would love to have you as an Outfiqe muse.")}
      ${input.note ? paragraphsHtml(input.note) : ""}
      ${emailButtonHtml("Start your application", input.applicationUrl)}
    `,
  }),
});

export const museEligibilityReachedTemplate = (input: {
  applicationUrl: string;
}): { subject: string; html: string } => ({
  subject: "You can now apply to become an Outfiqe muse",
  html: renderEmailLayout({
    preheader: "Tag the pieces you wear and earn when people buy them.",
    bodyHtml: `
      ${emailHeading("You can now apply to become a muse")}
      ${emailLede("Tag the pieces you wear and earn when people buy them.")}
      ${emailButtonHtml("Start your application", input.applicationUrl)}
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
