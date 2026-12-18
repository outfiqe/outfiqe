import type { Request, Response } from "express";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { requireBrandWorker, resolveBrandWorkspace } from "./crm-access.middleware.js";

const { findOrganizationBySubdomain, findMembershipByUserAndOrg } = vi.hoisted(() => ({
  findOrganizationBySubdomain: vi.fn(),
  findMembershipByUserAndOrg: vi.fn(),
}));

vi.mock("#config/env.config.js", () => ({ env: { TENANT_BASE_DOMAIN: "outfiqe.test" } }));
vi.mock("#middlewares/require-auth.js", () => ({
  requireAuthPrincipal: () => ({ userId: "member-user-id", role: "CUSTOMER" }),
  getAuthPrincipal: () => ({ userId: "member-user-id", role: "CUSTOMER" }),
}));
vi.mock("./crm-access.repository.js", () => ({
  crmAccessRepository: { findOrganizationBySubdomain, findMembershipByUserAndOrg },
}));
vi.mock("#modules/brands/brand.repository.js", () => ({ brandRepository: {} }));
vi.mock("#modules/brand-activity/brand-activity.recorder.js", () => ({
  brandActivityRecorder: {},
}));
vi.mock("#modules/platform-access/platform-access.service.js", () => ({
  platformAccessService: {},
}));
vi.mock("./crm-access.service.js", () => ({ crmAccessService: {} }));

const BRAND_ORGANIZATION = { id: "organization-id", linkedBrandId: "brand-id" };

const buildRequest = (host: string) =>
  ({ hostname: host, get: (_header: string) => undefined }) as Request;

const buildResponse = () => ({ locals: {} }) as Response;

describe("resolveBrandWorkspace", () => {
  const next = vi.fn();

  beforeEach(() => {
    next.mockReset();
    findOrganizationBySubdomain.mockReset();
    findMembershipByUserAndOrg.mockReset();
  });

  it("does nothing on the main site", async () => {
    const res = buildResponse();

    await resolveBrandWorkspace(buildRequest("outfiqe.test"), res, next);

    expect(next).toHaveBeenCalledWith();
    expect(res.locals).toEqual({});
    expect(findOrganizationBySubdomain).not.toHaveBeenCalled();
  });

  it("marks the request as working inside the brand workspace for an active member", async () => {
    findOrganizationBySubdomain.mockResolvedValue(BRAND_ORGANIZATION);
    findMembershipByUserAndOrg.mockResolvedValue({ id: "membership-id", status: "ACTIVE" });
    const res = buildResponse();

    await resolveBrandWorkspace(buildRequest("studio.outfiqe.test"), res, next);

    expect(next).toHaveBeenCalledWith();
    expect(res.locals.brandWorkspace).toEqual({ organizationId: "organization-id" });
    expect(findMembershipByUserAndOrg).toHaveBeenCalledWith("member-user-id", "organization-id");
  });

  it("refuses a member whose membership is not active", async () => {
    findOrganizationBySubdomain.mockResolvedValue(BRAND_ORGANIZATION);
    findMembershipByUserAndOrg.mockResolvedValue({ id: "membership-id", status: "SUSPENDED" });
    const res = buildResponse();

    await resolveBrandWorkspace(buildRequest("studio.outfiqe.test"), res, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: "FORBIDDEN", status: 403 }));
    expect(res.locals.brandWorkspace).toBeUndefined();
  });

  it("refuses someone who is not a member of that workspace", async () => {
    findOrganizationBySubdomain.mockResolvedValue(BRAND_ORGANIZATION);
    findMembershipByUserAndOrg.mockResolvedValue(null);

    await resolveBrandWorkspace(buildRequest("studio.outfiqe.test"), buildResponse(), next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: "FORBIDDEN", status: 403 }));
  });

  it("refuses a workspace that is not linked to a brand", async () => {
    findOrganizationBySubdomain.mockResolvedValue({ id: "organization-id", linkedBrandId: null });

    await resolveBrandWorkspace(buildRequest("partner.outfiqe.test"), buildResponse(), next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: "FORBIDDEN", status: 403 }));
    expect(findMembershipByUserAndOrg).not.toHaveBeenCalled();
  });

  it("answers not found for a workspace that does not exist", async () => {
    findOrganizationBySubdomain.mockResolvedValue(null);

    await resolveBrandWorkspace(buildRequest("ghost.outfiqe.test"), buildResponse(), next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ code: "ORGANIZATION_NOT_FOUND", status: 404 }),
    );
  });
});

describe("requireBrandWorker", () => {
  const next = vi.fn();

  beforeEach(() => {
    next.mockReset();
    findOrganizationBySubdomain.mockReset();
    findMembershipByUserAndOrg.mockReset();
  });

  it("keeps the brand-owner role requirement on the main site, so a shopper is refused", async () => {
    await requireBrandWorker(buildRequest("outfiqe.test"), buildResponse(), next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: "FORBIDDEN", status: 403 }));
    expect(findOrganizationBySubdomain).not.toHaveBeenCalled();
  });

  it("lets a shopper who is an active member through inside the workspace", async () => {
    findOrganizationBySubdomain.mockResolvedValue(BRAND_ORGANIZATION);
    findMembershipByUserAndOrg.mockResolvedValue({ id: "membership-id", status: "ACTIVE" });

    await requireBrandWorker(buildRequest("studio.outfiqe.test"), buildResponse(), next);

    expect(next).toHaveBeenCalledWith();
  });
});
