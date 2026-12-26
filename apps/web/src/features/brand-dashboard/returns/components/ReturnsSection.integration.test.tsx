import { Toaster } from "@outfiqe/design-system";
import { mswServer } from "@test/integration/msw/server";
import { createQueryClientWrapper } from "@test/integration/queryClientWrapper";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { ReturnsSection } from "./ReturnsSection";

const BRAND_RETURNS_URL = "/api/logistics/brand/returns";

const okJson = (data: unknown) => HttpResponse.json({ success: true, message: "ok", data });

const droppedOffReturn = {
  id: "return-1",
  orderId: "8b3f4e3a-6dac",
  source: "PARCEL_RETURNED",
  status: "DROPPED_OFF",
  createdAt: "2026-10-16T08:00:00.000Z",
  droppedOffAt: "2026-10-17T08:00:00.000Z",
  confirmedAt: null,
  isAutoConfirmed: false,
  fulfilmentGroupId: "group-1",
  lines: [
    { productName: "Linen Shirt", sizeLabel: "M", resellableQty: 1, damagedQty: 1, imageUrl: null },
  ],
};

const renderSection = () =>
  render(
    <>
      <ReturnsSection />
      <Toaster />
    </>,
    { wrapper: createQueryClientWrapper() },
  );

describe("ReturnsSection", () => {
  it("shows what came back and confirms it was received", async () => {
    let wasConfirmed = false;
    mswServer.use(
      http.get(BRAND_RETURNS_URL, () => okJson({ items: [droppedOffReturn], nextCursor: null })),
      http.post(`${BRAND_RETURNS_URL}/return-1/confirm`, () => {
        wasConfirmed = true;
        return okJson({ ...droppedOffReturn, status: "CONFIRMED" });
      }),
    );
    const user = userEvent.setup();
    renderSection();

    expect(await screen.findByText(/The customer didn't take the parcel/)).toBeInTheDocument();
    expect(screen.getByText("Size M · 1 fine · 1 damaged")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Linen Shirt/ })).toHaveAttribute(
      "href",
      "/manage-orders/group-1",
    );
    await user.click(screen.getByRole("button", { name: "Confirm received" }));

    await waitFor(() => expect(wasConfirmed).toBe(true));
  });

  it("says when a return was confirmed automatically, and when there are none", async () => {
    mswServer.use(
      http.get(BRAND_RETURNS_URL, () =>
        okJson({
          items: [{ ...droppedOffReturn, status: "CONFIRMED", isAutoConfirmed: true }],
          nextCursor: null,
        }),
      ),
    );
    renderSection();

    expect(await screen.findByText("Received (confirmed automatically)")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirm received" })).not.toBeInTheDocument();
  });

  it("keeps a return without a shipment unlinked", async () => {
    mswServer.use(
      http.get(BRAND_RETURNS_URL, () =>
        okJson({ items: [{ ...droppedOffReturn, fulfilmentGroupId: null }], nextCursor: null }),
      ),
    );
    renderSection();

    expect(await screen.findByText("Linen Shirt")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("loads the next page", async () => {
    mswServer.use(
      http.get(BRAND_RETURNS_URL, ({ request }) =>
        new URL(request.url).searchParams.get("cursor")
          ? okJson({
              items: [
                {
                  ...droppedOffReturn,
                  id: "return-2",
                  lines: [{ ...droppedOffReturn.lines[0], productName: "Wool Cap" }],
                },
              ],
              nextCursor: null,
            })
          : okJson({ items: [droppedOffReturn], nextCursor: "return-1" }),
      ),
    );
    renderSection();

    await userEvent.click(await screen.findByRole("button", { name: "Load more" }));

    expect(await screen.findByText("Wool Cap")).toBeInTheDocument();
  });

  it("explains the problem when returns can't be loaded", async () => {
    mswServer.use(
      http.get(BRAND_RETURNS_URL, () =>
        HttpResponse.json({ success: false, message: "Server error" }, { status: 500 }),
      ),
    );
    renderSection();

    expect(await screen.findByText(/couldn.t load your returns/i)).toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    mswServer.use(http.get(BRAND_RETURNS_URL, () => okJson({ items: [], nextCursor: null })));
    renderSection();

    expect(await screen.findByText("No returns right now.")).toBeInTheDocument();
  });
});
