import { env } from "#config/env.config.js";
import {
  brandVerificationApprovedTemplate,
  brandVerificationRejectedTemplate,
} from "#email-templates/brand.templates.js";
import { sendEmail } from "#lib/email.utils.js";
import logger from "#lib/winston.utils.js";
import { brandRepository } from "#modules/brands/brand.repository.js";
import { userRepository } from "#modules/users/user.repository.js";
import { describeError } from "#redis/redis.utils.js";

type BrandOwnerEmail = { subject: string; html: string; body: string };

const findBrandOwnerAddress = async (brandId: string): Promise<string | null> => {
  const ownerUserId = await brandRepository.findOwnerUserId(brandId);
  const owner = ownerUserId ? await userRepository.findById(ownerUserId) : null;
  if (owner?.email) return owner.email;
  const brand = await brandRepository.findById(brandId);
  return brand?.email ?? null;
};

const emailBrandOwner = async (brandId: string, message: BrandOwnerEmail): Promise<void> => {
  try {
    const to = await findBrandOwnerAddress(brandId);
    if (to) await sendEmail({ to, ...message });
  } catch (error) {
    logger.error(`Verification email failed for brand ${brandId}: ${describeError(error)}`);
  }
};

const compliancePageUrl = (): string => `${env.FRONTEND_URL}/compliance`;

export const verificationReviewNotifications = {
  approved(brandId: string, brandName: string): Promise<void> {
    const pageUrl = compliancePageUrl();
    return emailBrandOwner(brandId, {
      ...brandVerificationApprovedTemplate(brandName, pageUrl),
      body: `The business details for ${brandName} are verified. ${pageUrl}`,
    });
  },

  rejected(brandId: string, brandName: string, reason: string): Promise<void> {
    const pageUrl = compliancePageUrl();
    return emailBrandOwner(brandId, {
      ...brandVerificationRejectedTemplate(brandName, reason, pageUrl),
      body: `The business details for ${brandName} need changes: ${reason} ${pageUrl}`,
    });
  },
};
