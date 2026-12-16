import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { mswServer } from "@test/integration/msw/server";
import { grantOnlyPlatformPermissions } from "@test/platformPermissionsMock";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as saveFileModule from "@/lib/saveFile";

import { VerificationDetailPage } from "./VerificationDetailPage";

const API_BASE = "http://localhost:3000/api";
const BRAND_URL = `${API_BASE}/platform/brand-compliance/brands/brand-1`;
const SUBMITTED_AT = "2026-12-01T10:00:00.000Z";

const detail = {
  brand: {
    id: "brand-1",
    name: "Meridian Apparel",
    accountStatus: "ACTIVE",
    sellingHeldAt: null,
    suspendedAt: null,
    suspensionReason: null,
    suspensionExpiresAt: null,
  },
  verification: {
    status: "SUBMITTED",
    legalName: "Meridian Apparel Test Entity",
    businessType: "PRIVATE_LIMITED",
    registrationNumber: "TEST-REG",
    registrationAuthority: "Test authority",
    panNumber: "TEST-PAN",
    isVatRegistered: false,
    vatNumber: null,
    registeredAddress: "Test address",
    representativeName: "Camila",
    representativeRole: "Director",
    representativePhone: "9812345678",
    representativeEmail: "camila@outfiqe.test",
    complaintContact: "help@outfiqe.test",
    returnTerms: "Test return terms",
    submittedAt: SUBMITTED_AT,
    reviewedAt: null,
    rejectionReason: null,
    approvalNote: null,
    reviewedByName: null,
  },
  documents: [
    {
      id: "document-1",
      kind: "BUSINESS_REGISTRATION",
      fileName: "registration.pdf",
      mimeType: "application/pdf",
      sizeBytes: 2048,
      createdAt: SUBMITTED_AT,
    },
  ],
  pendingSellerAgreement: null,
  outstandingRequirements: ["VERIFICATION_AWAITING_REVIEW"],
  selling: { isEnforced: false, isHeld: false, canSell: true, blockers: [] },
};

const useDetailHandler = () =>
  mswServer.use(http.get(BRAND_URL, () => HttpResponse.json({ success: true, data: detail })));

const renderPage = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const rootRoute = createRootRoute();
  const detailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/_authenticated/compliance/brands/$brandId",
    component: VerificationDetailPage,
  });
  const listRoute = createRoute({ getParentRoute: () => rootRoute, path: "/compliance" });
  const router = createRouter({
    routeTree: rootRoute.addChildren([detailRoute, listRoute]),
    history: createMemoryHistory({
      initialEntries: ["/_authenticated/compliance/brands/brand-1"],
    }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
};

describe("VerificationDetailPage", () => {
  afterEach(() => vi.restoreAllMocks());

  it("downloads a document through the signed-in client", async () => {
    const saveFile = vi.spyOn(saveFileModule, "saveFile").mockImplementation(() => undefined);
    useDetailHandler();
    mswServer.use(
      http.get(`${BRAND_URL}/documents/document-1`, () => new HttpResponse("%PDF-test")),
    );
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Download registration.pdf" }));

    await waitFor(() => expect(saveFile).toHaveBeenCalledTimes(1));
    expect(saveFile.mock.calls[0]?.[1]).toBe("registration.pdf");
  });

  it("rejects with a reason and the submission that was reviewed", async () => {
    let rejection: unknown;
    useDetailHandler();
    mswServer.use(
      http.post(`${BRAND_URL}/reject`, async ({ request }) => {
        rejection = await request.json();
        return HttpResponse.json({ success: true, data: null });
      }),
    );
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Reject" }));
    await userEvent.click(screen.getByRole("button", { name: "Reject verification" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Write a short note to continue.");

    await userEvent.type(screen.getByLabelText("Reason"), "The number does not match.");
    await userEvent.click(screen.getByRole("button", { name: "Reject verification" }));

    await waitFor(() =>
      expect(rejection).toEqual({
        submittedAt: SUBMITTED_AT,
        reason: "The number does not match.",
      }),
    );
  });

  it("asks how the documents were checked before approving", async () => {
    let approval: unknown;
    useDetailHandler();
    mswServer.use(
      http.post(`${BRAND_URL}/approve`, async ({ request }) => {
        approval = await request.json();
        return HttpResponse.json({ success: true, data: null });
      }),
    );
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Approve" }));
    await userEvent.type(screen.getByLabelText("How the documents were checked"), "Seen");
    await userEvent.click(screen.getByRole("button", { name: "Approve verification" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Write at least 10 characters");
    expect(approval).toBeUndefined();

    await userEvent.type(
      screen.getByLabelText("How the documents were checked"),
      " at the registrar.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Approve verification" }));

    await waitFor(() =>
      expect(approval).toEqual({ submittedAt: SUBMITTED_AT, note: "Seen at the registrar." }),
    );
  });

  it("shows who approved a verified brand and how the documents were checked", async () => {
    mswServer.use(
      http.get(BRAND_URL, () =>
        HttpResponse.json({
          success: true,
          data: {
            ...detail,
            verification: {
              ...detail.verification,
              status: "VERIFIED",
              reviewedAt: SUBMITTED_AT,
              reviewedByName: "Example Reviewer",
              approvalNote: "Copy saved with the file.",
            },
          },
        }),
      ),
    );
    renderPage();

    expect(await screen.findByText(/Approved by Example Reviewer on/)).toBeInTheDocument();
    expect(screen.getByText(/Copy saved with the file\./)).toBeInTheDocument();
  });

  it("hides the review actions without the manage permission", async () => {
    grantOnlyPlatformPermissions("platform:compliance:read");
    useDetailHandler();
    renderPage();

    expect(await screen.findByText("Meridian Apparel Test Entity")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reject" })).not.toBeInTheDocument();
  });
});
