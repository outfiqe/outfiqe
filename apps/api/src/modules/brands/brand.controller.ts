import type { Request, Response } from "express";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { sendSuccess } from "#lib/api-response.utils.js";
import { getAuthPrincipal } from "#middlewares/require-auth.js";
import { validated } from "#middlewares/validate.js";
import { buildBrandActor } from "#modules/brand-activity/brand-activity.utils.js";
import type { ListBrandProductsQuery } from "#modules/products/product.schemas.js";
import { productService } from "#modules/products/product.service.js";

import type { BrandIdParam, ListBrandsQuery, UpdateBrandProfileBody } from "./brand.schemas.js";
import { brandService } from "./brand.service.js";
import { brandWorkspaceService } from "./brand-workspace.service.js";

export const brandController = {
  async listPublic(_req: Request, res: Response) {
    const query = validated.query<ListBrandsQuery>(res);
    const principal = getAuthPrincipal(res);

    const page = await brandService.listPublic(query, principal?.userId);
    sendSuccess(res, page, "Brands.");
  },

  async me(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);

    if (actor.workspace) {
      const brand = await brandService.getWorkspaceBrand(actor);
      sendSuccess(res, brand, "Your brand.");
      return;
    }
    const profile = await brandService.getMyBrand(actor.userId);
    sendSuccess(res, profile, "Your brand.");
  },

  async updateMe(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);

    const body = validated.body<UpdateBrandProfileBody>(res);
    const profile = await brandService.updateMyBrand(actor, body);
    sendSuccess(res, profile, "Brand profile updated.");
  },

  async getMyWorkspace(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);

    const workspace = await brandWorkspaceService.getMyWorkspace(actor);
    sendSuccess(res, workspace, "Your workspace.");
  },

  async createMyWorkspace(req: Request, res: Response) {
    const actor = buildBrandActor(req, res);

    const workspace = await brandWorkspaceService.createMyWorkspace(actor);
    sendSuccess(res, workspace, "Workspace created.", HTTP_STATUS.CREATED);
  },

  async getPublicById(_req: Request, res: Response) {
    const { id } = validated.params<BrandIdParam>(res);
    const principal = getAuthPrincipal(res);

    const profile = await brandService.getPublicProfile(id, principal?.userId);
    sendSuccess(res, profile, "Brand.");
  },

  async listProducts(_req: Request, res: Response) {
    const { id } = validated.params<BrandIdParam>(res);
    const query = validated.query<ListBrandProductsQuery>(res);
    const principal = getAuthPrincipal(res);

    const page = await productService.listPublicByBrand(id, query, principal?.userId);
    sendSuccess(res, page, "Brand products.");
  },
};
