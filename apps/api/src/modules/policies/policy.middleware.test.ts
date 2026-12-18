import type { Request, Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { POLICY_AUDIENCE } from "./policy.constants.js";
import { requireAcceptedPolicies } from "./policy.middleware.js";

const { listPendingDocuments, listPendingBrandDocumentsForBrand } = vi.hoisted(() => ({
  listPendingDocuments: vi.fn(),
  listPendingBrandDocumentsForBrand: vi.fn(),
}));

vi.mock("#middlewares/require-auth.js", () => ({
  requireAuthPrincipal: () => ({ userId: "staff-user-id", role: "CUSTOMER" }),
}));
vi.mock("./acceptance.service.js", () => ({
  policyAcceptanceService: { listPendingDocuments, listPendingBrandDocumentsForBrand },
}));
vi.mock("#modules/crm-access/crm-access.middleware.js", () => ({
  getResolvedOrganization: (res: Response) => res.locals.crmOrganization,
}));

const PENDING_SELLER_AGREEMENT = { slug: "seller-agreement", title: "Seller Agreement" };
const SELLER_AUDIENCES = [POLICY_AUDIENCE.USER, POLICY_AUDIENCE.BRAND];
const USER_AUDIENCES = [POLICY_AUDIENCE.USER];

const request = {} as Request;

const buildWorkspaceResponse = (linkedBrandId: string | null) => {
  const res = { locals: {} } as Response;
  res.locals.brandWorkspace = { organizationId: "organization-id" };
  res.locals.crmOrganization = { id: "organization-id", linkedBrandId };
  return res;
};

const mainSiteResponse = () => ({ locals: {} }) as Response;

describe("requireAcceptedPolicies", () => {
  const next = vi.fn();

  beforeEach(() => {
    next.mockReset();
    listPendingDocuments.mockReset().mockResolvedValue([]);
    listPendingBrandDocumentsForBrand.mockReset().mockResolvedValue([]);
  });

  it("refuses when the signed-in person has an agreement to accept", async () => {
    listPendingDocuments.mockResolvedValue([PENDING_SELLER_AGREEMENT]);

    await requireAcceptedPolicies(USER_AUDIENCES)(request, mainSiteResponse(), next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: "AGREEMENT_REQUIRED" }));
  });

  it("refuses workspace staff while the brand owner hasn't accepted the brand agreements", async () => {
    listPendingBrandDocumentsForBrand.mockResolvedValue([PENDING_SELLER_AGREEMENT]);

    await requireAcceptedPolicies(SELLER_AUDIENCES)(
      request,
      buildWorkspaceResponse("brand-id"),
      next,
    );

    expect(listPendingBrandDocumentsForBrand).toHaveBeenCalledWith("brand-id");
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: "BRAND_AGREEMENT_PENDING" }));
  });

  it("lets workspace staff through once the brand owner has accepted", async () => {
    await requireAcceptedPolicies(SELLER_AUDIENCES)(
      request,
      buildWorkspaceResponse("brand-id"),
      next,
    );

    expect(next).toHaveBeenCalledWith();
  });

  it("refuses a workspace that isn't linked to a brand", async () => {
    await requireAcceptedPolicies(SELLER_AUDIENCES)(request, buildWorkspaceResponse(null), next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: "BRAND_AGREEMENT_PENDING" }));
  });

  it("skips the brand owner check when the route needs no brand agreement", async () => {
    await requireAcceptedPolicies(USER_AUDIENCES)(
      request,
      buildWorkspaceResponse("brand-id"),
      next,
    );

    expect(listPendingBrandDocumentsForBrand).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith();
  });

  it("skips the brand owner check on the main site", async () => {
    await requireAcceptedPolicies(SELLER_AUDIENCES)(request, mainSiteResponse(), next);

    expect(listPendingBrandDocumentsForBrand).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith();
  });
});
