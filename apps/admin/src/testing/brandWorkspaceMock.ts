import { mswServer } from "@test/integration/msw/server";
import { http, HttpResponse } from "msw";

export const API_BASE = "http://localhost:3000/api";

type BrandWorkspaceMockOptions = {
  permissionKeys?: string[];
  isSuperAdmin?: boolean;
  linkedBrandId?: string | null;
  isAwaitingBrandOwner?: boolean;
  advancedFeaturesEnabled?: boolean;
};

export const mockBrandWorkspace = ({
  permissionKeys = [],
  isSuperAdmin = false,
  linkedBrandId = "brand-1",
  isAwaitingBrandOwner = false,
  advancedFeaturesEnabled = false,
}: BrandWorkspaceMockOptions = {}) =>
  mswServer.use(
    http.get(`${API_BASE}/crm/organization`, () =>
      HttpResponse.json({
        success: true,
        data: {
          id: "org-1",
          name: "Meridian",
          plan: "trial",
          trialEndsAt: null,
          linkedBrandId,
          superAdminMembershipId: "m-1",
          viewerIsSuperAdmin: isSuperAdmin,
          viewerPermissionKeys: permissionKeys,
          pendingOwnershipTransfer: null,
          advancedFeaturesEnabled,
          isAwaitingBrandOwner,
        },
      }),
    ),
  );

export const respondWithData = (data: unknown, status = 200) =>
  HttpResponse.json({ success: true, data }, { status });

export const respondWithError = (code: string, message: string, status = 403) =>
  HttpResponse.json({ success: false, code, message }, { status });
