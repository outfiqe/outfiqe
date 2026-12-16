import type { PlatformBusinessDetails } from "@outfiqe/types";

import { prisma } from "#db/prisma.js";
import logger from "#lib/winston.utils.js";

import { BUSINESS_DETAILS_SETTING_KEY } from "./business-details.constants.js";
import { type BusinessDetailsBody, businessDetailsSchema } from "./business-details.schemas.js";

const keepFilledDetails = (details: BusinessDetailsBody): PlatformBusinessDetails =>
  Object.fromEntries(Object.entries(details).filter(([, value]) => Boolean(value)));

export const businessDetailsService = {
  async read(): Promise<PlatformBusinessDetails> {
    const setting = await prisma.appSetting.findUnique({
      where: { key: BUSINESS_DETAILS_SETTING_KEY },
      select: { value: true },
    });
    if (!setting) return {};

    const stored = businessDetailsSchema.safeParse(setting.value);
    if (!stored.success) {
      logger.error("The stored platform business details could not be read.");
      return {};
    }
    return keepFilledDetails(stored.data);
  },

  async save(details: BusinessDetailsBody, updatedById: string): Promise<PlatformBusinessDetails> {
    const filledDetails = keepFilledDetails(details);
    await prisma.appSetting.upsert({
      where: { key: BUSINESS_DETAILS_SETTING_KEY },
      create: { key: BUSINESS_DETAILS_SETTING_KEY, value: filledDetails, updatedById },
      update: { value: filledDetails, updatedById },
    });
    return filledDetails;
  },
};
