import type { WithdrawOwnerType, WithdrawRequestStatus } from "@outfiqe/types";
import { z } from "zod";

const ownerTypeValues = ["CREATOR", "BUSINESS"] satisfies WithdrawOwnerType[];
export const ownerTypeSchema = z.enum(ownerTypeValues);
export type OwnerTypeValue = z.infer<typeof ownerTypeSchema>;

const statusValues = [
  "PENDING",
  "UNDER_REVIEW",
  "APPROVED",
  "PAID",
  "REJECTED",
] satisfies WithdrawRequestStatus[];
export const withdrawRequestStatusSchema = z.enum(statusValues);
export type WithdrawRequestStatusValue = z.infer<typeof withdrawRequestStatusSchema>;

export const withdrawRequestCountsSchema = z.record(withdrawRequestStatusSchema, z.number());
export type WithdrawRequestCounts = z.infer<typeof withdrawRequestCountsSchema>;

export const adminWithdrawRequestSchema = z.object({
  id: z.string(),
  source: z.enum(["STANDARD", "ACCOUNT_CLOSURE"]),
  ownerType: ownerTypeSchema,
  ownerName: z.string(),
  bankAccountId: z.string(),
  bankAccountLast4: z.string(),
  qrCodeImageUrl: z.string().nullable(),
  amount: z.number(),
  status: withdrawRequestStatusSchema,
  rejectionReason: z.string().nullable(),
  referenceNote: z.string().nullable(),
  requiresSecondSignOff: z.boolean(),
  firstApprovedById: z.string().nullable(),
  createdAt: z.string(),
  reviewedAt: z.string().nullable(),
  paidAt: z.string().nullable(),
});
export type AdminWithdrawRequest = z.infer<typeof adminWithdrawRequestSchema>;
