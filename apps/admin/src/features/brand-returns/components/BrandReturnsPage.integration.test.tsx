import {
  API_BASE,
  mockBrandWorkspace,
  respondWithData,
  respondWithError,
} from "@test/brandWorkspaceMock";
import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { BrandReturnsPage } from "./BrandReturnsPage";

const RETURNS_URL = `${API_BASE}/logistics/brand/returns`;

const brandReturn = (overrides: Record<string, unknown> = {}) => ({
  id: "r-1",
  orderId: "11111111-aaaa-bbbb-cccc-222222222222",
  fulfilmentGroupId: "g-1",
  source: "PARCEL_RETURNED",
  status: "DROPPED_OFF",
  createdAt: "2026-12-01T00:00:00.000Z",
  droppedOffAt: "2026-12-02T00:00:00.000Z",
  confirmedAt: null,
  isAutoConfirmed: false,
  lines: [
    {
      productName: "Linen shirt",
      imageUrl: null,
      sizeLabel: "M",
      resellableQty: 2,
      damagedQty: 1,
    },
  ],
  ...overrides,
});

const serveReturns = (items: unknown[], nextCursor: string | null = null) =>
  mswServer.use(http.get(RETURNS_URL, () => respondWithData({ items, nextCursor })));

const renderReturns = () => renderWithRouter(<BrandReturnsPage />, { path: "/brand/returns" });

describe("BrandReturnsPage", () => {
  it("lists what is coming back with its condition", async () => {
    mockBrandWorkspace({ permissionKeys: ["returns:handle"] });
    serveReturns([brandReturn()]);
    renderReturns();

    expect(await screen.findByText(/Order #11111111/)).toBeInTheDocument();
    expect(screen.getByText("Size M · 2 fine · 1 damaged")).toBeInTheDocument();
    expect(screen.getByText("Handed to you, please confirm")).toBeInTheDocument();
  });

  it("links a return to its order only for a role that can view orders", async () => {
    mockBrandWorkspace({ permissionKeys: ["returns:handle", "orders:view"] });
    serveReturns([brandReturn()]);
    renderReturns();

    expect(await screen.findByRole("link", { name: /Linen shirt/ })).toHaveAttribute(
      "href",
      "/brand/orders/g-1",
    );
  });

  it.each([
    [["returns:handle"], "g-1"],
    [["returns:handle", "orders:view"], null],
  ])(
    "does not link a return with permissions %j and order group %s",
    async (permissionKeys, fulfilmentGroupId) => {
      mockBrandWorkspace({ permissionKeys });
      serveReturns([brandReturn({ fulfilmentGroupId })]);
      renderReturns();

      await screen.findByText("Linen shirt");

      expect(screen.queryByRole("link", { name: /Linen shirt/ })).not.toBeInTheDocument();
    },
  );

  it("shows a loading state while returns load", async () => {
    mockBrandWorkspace({ permissionKeys: ["returns:handle"] });
    mswServer.use(http.get(RETURNS_URL, () => delay("infinite")));
    renderReturns();

    expect(await screen.findByRole("status", { name: "Loading returns" })).toBeInTheDocument();
  });

  it("shows an empty line when nothing is coming back", async () => {
    mockBrandWorkspace({ permissionKeys: ["returns:handle"] });
    serveReturns([]);
    renderReturns();

    expect(await screen.findByText("No returns right now.")).toBeInTheDocument();
  });

  it("shows an error banner when the list fails", async () => {
    mockBrandWorkspace({ permissionKeys: ["returns:handle"] });
    mswServer.use(
      http.get(RETURNS_URL, () =>
        HttpResponse.json({ success: false, message: "Returns are down." }, { status: 500 }),
      ),
    );
    renderReturns();

    expect(await screen.findByText("Returns are down.")).toBeInTheDocument();
  });

  it("confirms the items were received", async () => {
    mockBrandWorkspace({ permissionKeys: ["returns:handle"] });
    serveReturns([brandReturn()]);
    const confirmedIds: string[] = [];
    mswServer.use(
      http.post(`${RETURNS_URL}/r-1/confirm`, () => {
        confirmedIds.push("r-1");
        return respondWithData(brandReturn({ status: "CONFIRMED" }));
      }),
    );
    renderReturns();

    await userEvent.click(await screen.findByRole("button", { name: "Confirm received" }));

    await waitFor(() => expect(confirmedIds).toEqual(["r-1"]));
  });

  it("offers no confirmation until the rider has handed the items over", async () => {
    mockBrandWorkspace({ permissionKeys: ["returns:handle"] });
    serveReturns([brandReturn({ status: "ON_ROUND", droppedOffAt: null })]);
    renderReturns();

    expect(await screen.findByText("On its way to you")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirm received" })).not.toBeInTheDocument();
  });

  it("marks a return Outfiqe confirmed for the brand", async () => {
    mockBrandWorkspace({ permissionKeys: ["returns:handle"] });
    serveReturns([brandReturn({ status: "CONFIRMED", isAutoConfirmed: true })]);
    renderReturns();

    expect(await screen.findByText("Received (confirmed automatically)")).toBeInTheDocument();
  });

  it("says plainly that a person can't handle their own order", async () => {
    mockBrandWorkspace({ permissionKeys: ["returns:handle"] });
    serveReturns([brandReturn()]);
    mswServer.use(
      http.post(`${RETURNS_URL}/r-1/confirm`, () =>
        respondWithError("BRAND_SELF_DEALING", "You can't act on your own order."),
      ),
    );
    renderReturns();

    await userEvent.click(await screen.findByRole("button", { name: "Confirm received" }));

    expect(await screen.findByText("You can't handle your own order.")).toBeInTheDocument();
  });

  it("loads more returns", async () => {
    mockBrandWorkspace({ permissionKeys: ["returns:handle"] });
    mswServer.use(
      http.get(RETURNS_URL, ({ request }) => {
        const isSecondPage = new URL(request.url).searchParams.get("cursor") === "c-1";
        return respondWithData(
          isSecondPage
            ? {
                items: [
                  brandReturn({
                    id: "r-2",
                    orderId: "99999999-aaaa-bbbb-cccc-222222222222",
                    status: "AT_HUB",
                  }),
                ],
                nextCursor: null,
              }
            : { items: [brandReturn()], nextCursor: "c-1" },
        );
      }),
    );
    renderReturns();

    await userEvent.click(await screen.findByRole("button", { name: "Load more" }));

    expect(await screen.findByText(/Order #99999999/)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Load more" })).toBeNull());
  });

  it("says so when the role cannot handle returns", async () => {
    mockBrandWorkspace({ permissionKeys: ["orders:view"] });
    renderReturns();

    expect(
      await screen.findByRole("heading", { name: "You don't have access to this page" }),
    ).toBeInTheDocument();
  });
});
