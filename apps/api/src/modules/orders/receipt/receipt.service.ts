import type { OrderReceipt } from "@outfiqe/types";

import { businessDetailsService } from "#modules/business-details/business-details.service.js";

import { orderErrors } from "../order.errors.js";
import { type ReceiptOrderRow, receiptRepository } from "./receipt.repository.js";
import { toOrderReceipt } from "./receipt.utils.js";

const buildReceipt = async (order: ReceiptOrderRow | null): Promise<OrderReceipt> => {
  if (!order) throw orderErrors.notFound();
  return toOrderReceipt(order, await businessDetailsService.read());
};

export const receiptService = {
  async getForBuyer(userId: string, orderId: string): Promise<OrderReceipt> {
    return buildReceipt(await receiptRepository.findForBuyer(userId, orderId));
  },

  async getForPlatform(orderId: string): Promise<OrderReceipt> {
    return buildReceipt(await receiptRepository.findForPlatform(orderId));
  },
};
