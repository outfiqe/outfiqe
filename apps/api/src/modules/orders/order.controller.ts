import type { Request, Response } from "express";

import { HTTP_STATUS, IDEMPOTENCY_HEADER } from "#constants/http.constants.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validated } from "#middlewares/validate.js";
import { buildBrandActor } from "#modules/brand-activity/brand-activity.utils.js";

import type {
  AdvanceBrandFulfilmentGroupBody,
  AdvanceFulfilmentBody,
  CancelMyOrderBody,
  CancelOrderBody,
  CheckoutBody,
  CheckoutDeliveryCoverageQuery,
  FulfilmentGroupIdParam,
  ListAdminOrdersQuery,
  ListBrandFulfilmentGroupsQuery,
  ListOrdersQuery,
  OrderIdParam,
  RequestGroupCancellationBody,
  ReturnOrderBody,
} from "./order.schemas.js";
import { orderService } from "./order.service.js";
import { receiptService } from "./receipt/receipt.service.js";

const BUYER_CANCEL_DEFAULT_REASON = "Cancelled by buyer";

export const orderController = {
  async checkout(req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const body = validated.body<CheckoutBody>(res);
    const idempotencyKey = req.header(IDEMPOTENCY_HEADER);

    const order = await orderService.checkout(userId, body, idempotencyKey);
    sendSuccess(res, order, "Order placed.", HTTP_STATUS.CREATED);
  },

  async getCheckoutDeliveryCoverage(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const query = validated.query<CheckoutDeliveryCoverageQuery>(res);

    const coverage = await orderService.getCheckoutDeliveryCoverage(userId, query);
    sendSuccess(res, coverage, "Delivery coverage.");
  },

  async get(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const { orderId } = validated.params<OrderIdParam>(res);

    const order = await orderService.getOrder(userId, orderId);
    sendSuccess(res, order, "Order.");
  },

  async getReceipt(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const { orderId } = validated.params<OrderIdParam>(res);

    const receipt = await receiptService.getForBuyer(userId, orderId);
    sendSuccess(res, receipt, "Order receipt.");
  },

  async getReceiptAdmin(_req: Request, res: Response) {
    const { orderId } = validated.params<OrderIdParam>(res);
    const receipt = await receiptService.getForPlatform(orderId);
    sendSuccess(res, receipt, "Order receipt.");
  },

  async list(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const query = validated.query<ListOrdersQuery>(res);

    const page = await orderService.listOrders(userId, query);
    sendSuccess(res, page, "Your orders.");
  },

  async listAllAdmin(_req: Request, res: Response) {
    const query = validated.query<ListAdminOrdersQuery>(res);
    const page = await orderService.listAllAdmin(query);
    sendSuccess(res, page, "Orders.");
  },

  async getAdmin(_req: Request, res: Response) {
    const { orderId } = validated.params<OrderIdParam>(res);
    const order = await orderService.getOrderAdmin(orderId);
    sendSuccess(res, order, "Order.");
  },

  async advanceFulfilment(_req: Request, res: Response) {
    const { orderId } = validated.params<OrderIdParam>(res);
    const body = validated.body<AdvanceFulfilmentBody>(res);
    await orderService.advanceFulfilment(orderId, body);
    sendSuccess(res, null, "Order updated.");
  },

  async cancel(_req: Request, res: Response) {
    const { orderId } = validated.params<OrderIdParam>(res);
    const { reason } = validated.body<CancelOrderBody>(res);
    const { userId } = requireAuthPrincipal(res);

    await orderService.cancel(orderId, { type: "ADMIN", adminUserId: userId }, reason);
    sendSuccess(res, null, "Order cancelled.");
  },

  async markReturned(_req: Request, res: Response) {
    const { orderId } = validated.params<OrderIdParam>(res);
    const { reason } = validated.body<ReturnOrderBody>(res);
    const { userId } = requireAuthPrincipal(res);

    const returnOutcome = await orderService.markReturned(orderId, userId, reason);
    sendSuccess(res, returnOutcome, "Order marked as returned.");
  },

  async cancelMine(_req: Request, res: Response) {
    const { orderId } = validated.params<OrderIdParam>(res);
    const { reason } = validated.body<CancelMyOrderBody>(res);
    const { userId } = requireAuthPrincipal(res);

    await orderService.cancel(
      orderId,
      { type: "BUYER", userId },
      reason ?? BUYER_CANCEL_DEFAULT_REASON,
    );
    sendSuccess(res, null, "Order cancelled.");
  },

  async listMyBrandFulfilmentGroups(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const query = validated.query<ListBrandFulfilmentGroupsQuery>(res);

    const page = await orderService.listBrandFulfilmentGroups(userId, query);
    sendSuccess(res, page, "Your brand's shipments.");
  },

  async getMyBrandFulfilmentGroup(_req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const { groupId } = validated.params<FulfilmentGroupIdParam>(res);

    const group = await orderService.getBrandFulfilmentGroup(userId, groupId);
    sendSuccess(res, group, "Shipment.");
  },

  async advanceMyBrandFulfilmentGroup(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { groupId } = validated.params<FulfilmentGroupIdParam>(res);
    const body = validated.body<AdvanceBrandFulfilmentGroupBody>(res);

    const group = await orderService.advanceBrandFulfilmentGroup(actor, groupId, body);
    sendSuccess(res, group, "Shipment updated.");
  },

  async requestMyBrandFulfilmentGroupCancellation(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { groupId } = validated.params<FulfilmentGroupIdParam>(res);
    const { reason } = validated.body<RequestGroupCancellationBody>(res);

    await orderService.requestBrandFulfilmentGroupCancellation(actor, groupId, reason);
    sendSuccess(res, null, "Cancellation requested.");
  },
};
