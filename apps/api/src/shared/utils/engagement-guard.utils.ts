import { HTTP_STATUS } from "#constants/http.constants.js";
import { UserRole } from "#generated/prisma/enums.js";
import { AppError } from "#middlewares/error-handler.js";
import { userRepository } from "#modules/users/user.repository.js";

const DEFAULT_CODE = "ADMIN_CANNOT_ENGAGE";
const DEFAULT_MESSAGE =
  "Staff and rider accounts can't cheriq, chime, or drop � this keeps trending and payouts based on real audience activity.";

const ENGAGING_ROLES: ReadonlySet<UserRole> = new Set([UserRole.CUSTOMER, UserRole.BRAND_OWNER]);

export const assertCanEngage = async (
  userId: string,
  overrides?: { code?: string; message?: string },
): Promise<void> => {
  const user = await userRepository.findById(userId);
  if (user && !ENGAGING_ROLES.has(user.role)) {
    throw new AppError(
      overrides?.code ?? DEFAULT_CODE,
      overrides?.message ?? DEFAULT_MESSAGE,
      HTTP_STATUS.FORBIDDEN,
    );
  }
};
