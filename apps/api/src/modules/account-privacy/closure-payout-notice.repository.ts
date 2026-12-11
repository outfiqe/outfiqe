import { prisma } from "#db/prisma.js";
import type { ClosurePayoutNoticeOutcome } from "#generated/prisma/enums.js";

const NO_ROWS = 0;

export const closurePayoutNoticeRepository = {
  async claim(withdrawRequestId: string, outcome: ClosurePayoutNoticeOutcome): Promise<boolean> {
    const { count } = await prisma.closurePayoutNotice.createMany({
      data: [{ withdrawRequestId, outcome }],
      skipDuplicates: true,
    });
    return count > NO_ROWS;
  },

  async release(withdrawRequestId: string, outcome: ClosurePayoutNoticeOutcome): Promise<void> {
    await prisma.closurePayoutNotice.deleteMany({ where: { withdrawRequestId, outcome } });
  },

  async findBankAccountLast4(bankAccountId: string): Promise<string | null> {
    const bankAccount = await prisma.bankAccount.findUnique({
      where: { id: bankAccountId },
      select: { accountNumberLast4: true },
    });
    return bankAccount?.accountNumberLast4 ?? null;
  },
};
