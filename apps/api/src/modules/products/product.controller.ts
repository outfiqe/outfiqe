import { PRODUCT_AUDIENCE_LABEL } from "@outfiqe/utils";
import type { Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { getAuthPrincipal, requireAuthPrincipal } from "#middlewares/require-auth.js";
import { validated } from "#middlewares/validate.js";
import { buildBrandActor } from "#modules/brand-activity/brand-activity.utils.js";
import { getPlatformPrincipal } from "#modules/platform-access/platform-access.middleware.js";
import { PLATFORM_AUDIT_ACTION } from "#modules/platform-audit/platform-audit.constants.js";
import { platformAudit } from "#modules/platform-audit/platform-audit.service.js";

import type {
  AdjustStockBody,
  AutocompleteQuery,
  BulkUpdateProductAudienceBody,
  CreateProductBody,
  ListFittingProductsQuery,
  ListMineProductsQuery,
  ListPublicProductsQuery,
  ListReviewProductsQuery,
  ProductIdParam,
  SetProductDiscountBody,
  UpdateProductAudienceBody,
  UpdateProductBody,
  UpdateProductDiscountBody,
  UpdateSizeChartBody,
} from "./product.schemas.js";
import { productService } from "./product.service.js";

const PRODUCT_AUDIT_TARGET_TYPE = "product";

type ProductReviewAudit = { action: string; summary: string; productId: string };

const recordProductReviewAudit = (
  req: Request,
  res: Response,
  { action, summary, productId }: ProductReviewAudit,
) =>
  platformAudit.record({
    actorUserId: getPlatformPrincipal(res).actorUserId,
    action,
    summary,
    targetType: PRODUCT_AUDIT_TARGET_TYPE,
    targetId: productId,
    ipAddress: req.ip ?? null,
  });

export const productController = {
  async create(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const body = validated.body<CreateProductBody>(res);

    const product = await productService.create(actor, body);
    sendSuccess(res, product, "Product submitted for review.", HTTP_STATUS.CREATED);
  },

  async update(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { id } = validated.params<ProductIdParam>(res);
    const body = validated.body<UpdateProductBody>(res);

    const product = await productService.update(actor, id, body);
    sendSuccess(res, product, "Product updated.");
  },

  async updateSizeChart(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { id } = validated.params<ProductIdParam>(res);
    const body = validated.body<UpdateSizeChartBody>(res);

    const product = await productService.updateSizeChart(actor, id, body);
    sendSuccess(res, product, "Size chart saved.");
  },

  async adjustStock(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { id } = validated.params<ProductIdParam>(res);
    const body = validated.body<AdjustStockBody>(res);

    const sizes = await productService.adjustStock(actor, id, body);
    sendSuccess(res, sizes, "Stock updated.");
  },

  async delete(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { id } = validated.params<ProductIdParam>(res);

    await productService.delete(actor, id);
    sendSuccess(res, null, "Product deleted.");
  },

  async setDiscount(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { id } = validated.params<ProductIdParam>(res);
    const body = validated.body<SetProductDiscountBody>(res);

    const discount = await productService.setDiscount(actor, id, body);
    sendSuccess(res, discount, "Discount created.", HTTP_STATUS.CREATED);
  },

  async updateDiscount(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { id } = validated.params<ProductIdParam>(res);
    const body = validated.body<UpdateProductDiscountBody>(res);

    const discount = await productService.updateDiscount(actor, id, body);
    sendSuccess(res, discount, "Discount updated.");
  },

  async removeDiscount(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { id } = validated.params<ProductIdParam>(res);

    await productService.removeDiscount(actor, id);
    sendSuccess(res, null, "Discount removed.");
  },

  async listMine(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const query = validated.query<ListMineProductsQuery>(res);
    const page = await productService.listMine(actor, query);
    sendSuccess(res, page, "Your products.");
  },

  async getMineById(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const { id } = validated.params<ProductIdParam>(res);
    const product = await productService.getMineById(actor, id);
    sendSuccess(res, product, "Your product.");
  },

  async getMineAudienceSummary(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const summary = await productService.getMineAudienceSummary(actor);
    sendSuccess(res, summary, "Your unlabelled products.");
  },

  async setMineAudience(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);
    const body = validated.body<BulkUpdateProductAudienceBody>(res);

    const result = await productService.setMineAudience(actor, body);
    sendSuccess(res, result, "Products labelled.");
  },

  async setAudienceForReview(req: Request, res: Response) {
    const { id } = validated.params<ProductIdParam>(res);
    const { audience } = validated.body<UpdateProductAudienceBody>(res);

    const { product, hasChanged } = await productService.setAudienceForReview(id, audience);
    if (hasChanged) {
      await recordProductReviewAudit(req, res, {
        action: PLATFORM_AUDIT_ACTION.PRODUCT_AUDIENCE_CHANGED,
        summary: `Labelled the product ${product.name} as ${PRODUCT_AUDIENCE_LABEL[audience]}`,
        productId: id,
      });
    }
    sendSuccess(res, product, "Product labelled.");
  },

  async listForReview(_req: Request, res: Response) {
    const query = validated.query<ListReviewProductsQuery>(res);
    const page = await productService.listForReview(query);
    sendSuccess(res, page, "Products awaiting review.");
  },

  async autocomplete(_req: Request, res: Response) {
    const query = validated.query<AutocompleteQuery>(res);
    const suggestions = await productService.autocomplete(query);
    sendSuccess(res, suggestions, "Suggestions.");
  },

  async listPublic(_req: Request, res: Response) {
    const query = validated.query<ListPublicProductsQuery>(res);
    const principal = getAuthPrincipal(res);
    const page = await productService.listPublic(query, principal?.userId);
    sendSuccess(res, page, "Products.");
  },

  async listTrending(_req: Request, res: Response) {
    const principal = getAuthPrincipal(res);
    const products = await productService.listTrending(principal?.userId);
    sendSuccess(res, products, "Trending products.");
  },

  async listSale(_req: Request, res: Response) {
    const principal = getAuthPrincipal(res);
    const products = await productService.listSale(principal?.userId);
    sendSuccess(res, products, "Sale products.");
  },

  async listNewArrivals(_req: Request, res: Response) {
    const principal = getAuthPrincipal(res);
    const products = await productService.listNewArrivals(principal?.userId);
    sendSuccess(res, products, "New arrivals.");
  },

  async listFitting(_req: Request, res: Response) {
    const query = validated.query<ListFittingProductsQuery>(res);
    const viewerId = getAuthPrincipal(res)?.userId;
    sendSuccess(res, await productService.listFitting(query, viewerId), "Products that fit.");
  },

  async getPublicById(_req: Request, res: Response) {
    const { id } = validated.params<ProductIdParam>(res);
    const principal = getAuthPrincipal(res);
    const product = await productService.getPublicDetail(id, principal?.userId);
    sendSuccess(res, product, "Product.");
  },

  async approve(req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const { id } = validated.params<ProductIdParam>(res);

    const { name } = await productService.approve(id, userId);
    await recordProductReviewAudit(req, res, {
      action: PLATFORM_AUDIT_ACTION.PRODUCT_APPROVED,
      summary: `Approved the product ${name}`,
      productId: id,
    });
    sendSuccess(res, null, "Product approved.");
  },

  async reject(req: Request, res: Response) {
    const { userId } = requireAuthPrincipal(res);
    const { id } = validated.params<ProductIdParam>(res);

    const { name } = await productService.reject(id, userId);
    await recordProductReviewAudit(req, res, {
      action: PLATFORM_AUDIT_ACTION.PRODUCT_REJECTED,
      summary: `Rejected the product ${name}`,
      productId: id,
    });
    sendSuccess(res, null, "Product rejected.");
  },
};
