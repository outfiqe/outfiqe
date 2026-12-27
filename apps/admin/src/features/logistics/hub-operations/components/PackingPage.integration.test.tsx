import { Toaster } from "@outfiqe/design-system";
import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { buildHub, emptyPage, HUBS_URL, okJson } from "../../testing/logisticsFixtures";
import { PackingPage } from "./PackingPage";

const HUB_API_BASE = "http://localhost:3000/api/logistics/hub";

const buildOrderToPack = (overrides: Record<string, unknown> = {}) => ({
  orderId: "order-1234-abcd",
  placedAt: "2026-10-16T04:00:00.000Z",
  customerName: "Asha Rai",
  city: "Kathmandu",
  paymentMethod: "COD",
  pickupsStillComing: 0,
  shelfSpotNumber: null,
  pickupsAtHub: [
    {
      fulfilmentGroupId: "group-1",
      brandName: "Kathmandu Knits",
      bagTagCode: "BT4410ABCD",
      isInspected: false,
      items: [
        {
          orderItemId: "item-1",
          productName: "Wool Scarf",
          sizeLabel: "One size",
          units: 2,
          inspectionStatus: "NOT_INSPECTED",
          failedQty: 0,
        },
      ],
    },
  ],
  otherPickups: [],
  ...overrides,
});

const buildBagLookup = (overrides: Record<string, unknown> = {}) => ({
  fulfilmentGroupId: "group-1",
  orderId: "order-1234-abcd",
  placedAt: "2026-10-16T04:00:00.000Z",
  brandName: "Kathmandu Knits",
  bagTagCode: "BT4410ABCD",
  pickupStatus: "AT_HUB",
  items: [{ productName: "Wool Scarf", sizeLabel: "One size", qty: 2, refundedQty: 1 }],
  parcel: null,
  isWaitingToPack: false,
  orderToPack: null,
  ...overrides,
});

const scanBag = async (user: ReturnType<typeof userEvent.setup>, code: string) => {
  await user.type(await screen.findByLabelText("Scan a bag: sticker or pickup code"), code);
  await user.keyboard("{Enter}");
};

const renderPacking = () =>
  renderWithRouter(
    <>
      <PackingPage />
      <Toaster />
    </>,
    { path: "/logistics/packing" },
  );

describe("PackingPage", () => {
  it("shows each order's shelf and whether all its bags are here", async () => {
    mswServer.use(
      http.get(HUBS_URL, () => okJson({ hubs: [buildHub()] })),
      http.get(`${HUB_API_BASE}/orders-to-pack`, () =>
        okJson({
          items: [
            buildOrderToPack({ shelfSpotNumber: 4 }),
            buildOrderToPack({ orderId: "order-5678-efgh", pickupsStillComing: 1 }),
          ],
          nextCursor: null,
        }),
      ),
    );

    renderPacking();

    expect(await screen.findByText("Shelf 4")).toBeInTheDocument();
    expect(screen.getAllByText("All bags here")).toHaveLength(1);
    expect(screen.getAllByText(/^Shelf /)).toHaveLength(1);
  });

  it("shows an empty state when nothing is at the hub", async () => {
    mswServer.use(
      http.get(HUBS_URL, () => okJson({ hubs: [buildHub()] })),
      http.get(`${HUB_API_BASE}/orders-to-pack`, () => okJson(emptyPage)),
    );

    renderPacking();

    expect(await screen.findByText(/Nothing to pack/)).toBeInTheDocument();
  });

  it("inspects a bag, recording a failed unit, before packing is allowed", async () => {
    let inspectionBody: unknown;
    mswServer.use(
      http.get(HUBS_URL, () => okJson({ hubs: [buildHub()] })),
      http.get(`${HUB_API_BASE}/orders-to-pack`, () =>
        okJson({ items: [buildOrderToPack()], nextCursor: null }),
      ),
      http.post(`${HUB_API_BASE}/pickups/group-1/inspection`, async ({ request }) => {
        inspectionBody = await request.json();
        return okJson({
          fulfilmentGroupId: "group-1",
          orderId: "order-1234-abcd",
          failedUnits: 1,
          refundId: "refund-1",
          pickupStatus: "AT_HUB",
        });
      }),
    );
    const user = userEvent.setup();
    renderPacking();

    expect(await screen.findByRole("button", { name: "Pack parcel" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Inspect" }));
    const dialog = await screen.findByRole("dialog");
    await user.selectOptions(within(dialog).getByLabelText(/Wool Scarf/), "1");
    await user.click(within(dialog).getByRole("button", { name: "Save and refund" }));

    await waitFor(() =>
      expect(inspectionBody).toEqual({ lines: [{ orderItemId: "item-1", failedQty: 1 }] }),
    );
  });

  it("asks before packing only the bags that have arrived", async () => {
    let packBody: unknown;
    mswServer.use(
      http.get(HUBS_URL, () => okJson({ hubs: [buildHub()] })),
      http.get(`${HUB_API_BASE}/orders-to-pack`, () =>
        okJson({
          items: [
            buildOrderToPack({
              pickupsStillComing: 1,
              pickupsAtHub: [
                {
                  ...buildOrderToPack().pickupsAtHub[0],
                  isInspected: true,
                },
              ],
              otherPickups: [
                {
                  fulfilmentGroupId: "group-2",
                  brandName: "Patan Prints",
                  pickupStatus: "PICKED_UP",
                },
              ],
            }),
          ],
          nextCursor: null,
        }),
      ),
      http.post(`${HUB_API_BASE}/orders/order-1234-abcd/parcels`, async ({ request }) => {
        packBody = await request.json();
        return okJson(
          {
            shipmentId: "shipment-1",
            trackingCode: "OFQ7K2M9QAB",
            status: "PACKED",
            codAmountToCollect: 1200,
            fulfilmentGroupIds: ["group-1"],
            booking: null,
          },
          201,
        );
      }),
    );
    const user = userEvent.setup();
    renderPacking();

    expect(await screen.findByText(/Patan Prints \(On the way to the hub\)/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Pack parcel" }));
    const dialog = await screen.findByRole("dialog");
    const packButton = within(dialog).getByRole("button", { name: "Pack parcel" });
    expect(packButton).toBeDisabled();
    await user.click(within(dialog).getByRole("checkbox"));
    await user.click(packButton);

    await waitFor(() =>
      expect(packBody).toEqual({
        partnerId: null,
        weightGrams: 1000,
        parcelCount: 1,
        packsOnlyPickupsAtHub: true,
      }),
    );
    expect(await screen.findByText(/Packed as OFQ-7K2M-9QAB/)).toBeInTheDocument();
  });

  it("shows each bag's sticker code, or says there is none", async () => {
    mswServer.use(
      http.get(HUBS_URL, () => okJson({ hubs: [buildHub()] })),
      http.get(`${HUB_API_BASE}/orders-to-pack`, () =>
        okJson({
          items: [
            buildOrderToPack({
              pickupsAtHub: [
                buildOrderToPack().pickupsAtHub[0],
                {
                  ...buildOrderToPack().pickupsAtHub[0],
                  fulfilmentGroupId: "group-2",
                  brandName: "Patan Prints",
                  bagTagCode: null,
                },
              ],
            }),
          ],
          nextCursor: null,
        }),
      ),
    );

    renderPacking();

    expect(await screen.findByText("BT4410ABCD")).toBeInTheDocument();
    expect(screen.getByText("No sticker")).toBeInTheDocument();
  });

  it("brings a scanned bag's order to the top once, highlighted, for read-only staff", async () => {
    let lookupQuery = "";
    mswServer.use(
      http.get(HUBS_URL, () => okJson({ hubs: [buildHub()] })),
      http.get(`${HUB_API_BASE}/orders-to-pack`, () =>
        okJson({ items: [buildOrderToPack()], nextCursor: null }),
      ),
      http.get(`${HUB_API_BASE}/bags/lookup`, ({ request }) => {
        lookupQuery = new URL(request.url).search;
        return okJson(buildBagLookup({ isWaitingToPack: true, orderToPack: buildOrderToPack() }));
      }),
    );
    const user = userEvent.setup();
    renderPacking();
    await screen.findByText("Asha Rai · Kathmandu");

    await scanBag(user, "bt4410-abcd");

    expect(await screen.findByText("Scanned bag")).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("listitem", { current: true })).toHaveTextContent("Kathmandu Knits");
    expect(lookupQuery).toBe("?hubId=hub-1&code=BT4410ABCD");
  });

  it("describes a delivered bag and clears it for the next scan", async () => {
    mswServer.use(
      http.get(HUBS_URL, () => okJson({ hubs: [buildHub()] })),
      http.get(`${HUB_API_BASE}/orders-to-pack`, () => okJson(emptyPage)),
      http.get(`${HUB_API_BASE}/bags/lookup`, () =>
        okJson(
          buildBagLookup({
            pickupStatus: "IN_PARCEL",
            parcel: {
              shipmentId: "shipment-1",
              trackingCode: "OFQ7K2M9QAB",
              displayTrackingCode: "OFQ-7K2M-9QAB",
              status: "DELIVERED",
              deliveredAt: "2026-10-20T04:00:00.000Z",
            },
          }),
        ),
      ),
    );
    const user = userEvent.setup();
    renderPacking();
    await screen.findByText(/Nothing to pack/);

    await scanBag(user, "BT4410ABCD");

    expect(await screen.findByText("What's in this bag")).toBeInTheDocument();
    expect(screen.getByText("OFQ-7K2M-9QAB")).toBeInTheDocument();
    expect(screen.getByText(/delivered/)).toBeInTheDocument();
    expect(screen.getByRole("listitem")).toHaveTextContent(
      "Wool Scarf · One size × 2 (1 refunded)",
    );
    await user.click(screen.getByRole("button", { name: "Scan another bag" }));
    expect(screen.queryByText("What's in this bag")).not.toBeInTheDocument();
  });

  it("explains a code it cannot read or does not know", async () => {
    mswServer.use(
      http.get(HUBS_URL, () => okJson({ hubs: [buildHub()] })),
      http.get(`${HUB_API_BASE}/orders-to-pack`, () => okJson(emptyPage)),
      http.get(`${HUB_API_BASE}/bags/lookup`, () =>
        HttpResponse.json(
          { success: false, code: "CODE_NOT_RECOGNISED", message: "We don't know that code." },
          { status: 404 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderPacking();
    await screen.findByText(/Nothing to pack/);

    await scanBag(user, "NOPE");
    expect(screen.getByRole("alert")).toHaveTextContent("isn't an Outfiqe sticker or pickup code");
    await scanBag(user, "ZZZZZZZZZZ");

    expect(await screen.findByText(/We don't know that code./)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
