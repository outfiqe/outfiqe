import {
  API_BASE,
  mockBrandWorkspace,
  respondWithData,
  respondWithError,
} from "@test/brandWorkspaceMock";
import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { OUTFIT_OFFERS_FEATURE_FLAG } from "../constants/outfitOffersFeature.constants";
import { BrandOutfitOffersPage } from "./BrandOutfitOffersPage";

const OFFERS_URL = `${API_BASE}/outfit-offers`;
const PERMISSION_KEYS = ["outfit_offers:manage"];

const outfitOffer = (overrides: Record<string, unknown> = {}) => ({
  id: "o-1",
  outfitId: "b-1",
  outfitTitle: "Summer set",
  creator: { id: "c-1", name: "Asha", handle: "asha", avatarUrl: null },
  amount: 5000,
  note: "Love your style",
  status: "AWAITING_RESPONSE",
  refundStatus: "NOT_NEEDED",
  acceptBy: "2026-12-10T00:00:00.000Z",
  postBy: null,
  releaseAt: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  viewerSide: "BRAND",
  ...overrides,
});

const serveOffers = (items: unknown[], nextCursor: string | null = null) =>
  mswServer.use(http.get(`${OFFERS_URL}/sent`, () => respondWithData({ items, nextCursor })));

const FEATURE_FLAGS_URL = `${API_BASE}/feature-flags/mine`;

const renderOffers = ({
  enabledKeys = [OUTFIT_OFFERS_FEATURE_FLAG],
}: { enabledKeys?: string[] } = {}) => {
  mswServer.use(http.get(FEATURE_FLAGS_URL, () => respondWithData({ enabledKeys })));
  return renderWithRouter(<BrandOutfitOffersPage />, { path: "/brand/outfit-offers" });
};

describe("BrandOutfitOffersPage", () => {
  it("lists the offers the brand sent", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    serveOffers([outfitOffer()]);
    renderOffers();

    expect(await screen.findByText("To Asha")).toBeInTheDocument();
    expect(screen.getByText("Rs. 5,000")).toBeInTheDocument();
    expect(screen.getByText("Waiting for answer")).toBeInTheDocument();
    expect(screen.getByText("Summer set")).toBeInTheDocument();
  });

  it("says offers aren't available yet while the feature is switched off", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    renderOffers({ enabledKeys: [] });

    expect(await screen.findByText("Outfit offers aren't available yet.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows a loading state while offers load", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    mswServer.use(http.get(`${OFFERS_URL}/sent`, () => delay("infinite")));
    renderOffers();

    expect(await screen.findByRole("status", { name: "Loading offers" })).toBeInTheDocument();
  });

  it("shows an empty line when no offer was sent", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    serveOffers([]);
    renderOffers();

    expect(await screen.findByText(/You haven't sent any offers yet/)).toBeInTheDocument();
  });

  it("shows an error banner when the list fails", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    mswServer.use(
      http.get(`${OFFERS_URL}/sent`, () =>
        HttpResponse.json({ success: false, message: "Offers are down." }, { status: 500 }),
      ),
    );
    renderOffers();

    expect(await screen.findByText("Offers are down.")).toBeInTheDocument();
  });

  it("explains an offer whose refund is handled by hand", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    serveOffers([outfitOffer({ status: "DECLINED", refundStatus: "NEEDS_MANUAL_REFUND" })]);
    renderOffers();

    expect(await screen.findByText(/refunding this by hand/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel offer" })).not.toBeInTheDocument();
  });

  it("points an unpaid offer to the brand owner", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    serveOffers([outfitOffer({ status: "PAYMENT_PENDING", acceptBy: null })]);
    renderOffers();

    expect(
      await screen.findByText("The brand owner finishes this payment on Outfiqe."),
    ).toBeInTheDocument();
  });

  it("cancels an offer after confirming", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    serveOffers([outfitOffer()]);
    const cancelledIds: string[] = [];
    mswServer.use(
      http.post(`${OFFERS_URL}/o-1/cancel`, () => {
        cancelledIds.push("o-1");
        return respondWithData(outfitOffer({ status: "CANCELLED" }));
      }),
    );
    renderOffers();

    await userEvent.click(await screen.findByRole("button", { name: "Cancel offer" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel offer" }));

    await waitFor(() => expect(cancelledIds).toEqual(["o-1"]));
  });

  it("says plainly that a person can't cancel their own offer", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    serveOffers([outfitOffer()]);
    mswServer.use(
      http.post(`${OFFERS_URL}/o-1/cancel`, () =>
        respondWithError("BRAND_SELF_DEALING", "You can't act on your own offer."),
      ),
    );
    renderOffers();

    await userEvent.click(await screen.findByRole("button", { name: "Cancel offer" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel offer" }));

    expect(await screen.findByText("You can't handle your own order.")).toBeInTheDocument();
  });

  it("loads more offers", async () => {
    mockBrandWorkspace({ permissionKeys: PERMISSION_KEYS });
    mswServer.use(
      http.get(`${OFFERS_URL}/sent`, ({ request }) => {
        const isSecondPage = new URL(request.url).searchParams.get("cursor") === "c-1";
        return respondWithData(
          isSecondPage
            ? {
                items: [
                  outfitOffer({
                    id: "o-2",
                    creator: { id: "c-2", name: "Bina", handle: "bina", avatarUrl: null },
                  }),
                ],
                nextCursor: null,
              }
            : { items: [outfitOffer()], nextCursor: "c-1" },
        );
      }),
    );
    renderOffers();

    await userEvent.click(await screen.findByRole("button", { name: "Load more" }));

    expect(await screen.findByText("To Bina")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Load more" })).toBeNull());
  });

  it("says so when the role cannot manage offers", async () => {
    mockBrandWorkspace({ permissionKeys: ["orders:view"] });
    renderOffers();

    expect(
      await screen.findByRole("heading", { name: "You don't have access to this page" }),
    ).toBeInTheDocument();
  });
});
