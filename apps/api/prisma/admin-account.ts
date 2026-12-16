import { UserRole } from "../src/generated/prisma/enums.js";
import { prisma } from "../src/shared/db/prisma.js";

export const assertEmailIsNewOrAdmin = async (email: string): Promise<void> => {
  const existingAccount = await prisma.user.findUnique({
    where: { email },
    select: { role: true },
  });

  if (existingAccount && existingAccount.role !== UserRole.ADMIN) {
    throw new Error(
      `${email} already belongs to a ${existingAccount.role} account. One account holds one role, ` +
        "so it can't be turned into an admin. Use a different email address.",
    );
  }
};
