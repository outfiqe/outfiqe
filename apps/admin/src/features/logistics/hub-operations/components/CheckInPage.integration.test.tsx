import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { buildHub, HUBS_URL, okJson } from "../../testing/logisticsFixtures";
import { CheckInPage } from "./CheckInPage";
import { HandoverPage } from "./HandoverPage";

const HUB_API_BASE = "http://localhost:3000/api/logistics/hub";

const checkedInBag = {
  fulfilmentGroupId: "group-1",
  orderId: "order-1",
  brandName: "Kathmandu Knits",
  bagTagCode: "BT4410ABCD",
  pickupStatus: "AT_HUB",
  expectedUnits: 3,
  countedUnits: 3,
  hasCountMismatch: false,
  shelf: {
    isInUse: false,
    isBagWaitingToPack: true,
    spotNumber: null,
    bagsAtHub: 1,
    bagsExpected: 1,
  },
};

const typeCode = async (user: ReturnType<typeof userEvent.setup>, label: string, code: string) => {
  await user.type(await screen.findByLabelText(label), code);
  await user.keyboard("{Enter}");
};

const PICKUP_LABEL = "Pickup or sticker code";
const STICKER_LABEL = "Sticker code";

const refusal = (code: string, message: string) =>
  HttpResponse.json({ success: false, code, message }, { status: 409 });

const recordCheckIns = (respond: (attempt: number) => Response) => {
  const sentBodies: unknown[] = [];
  const sentKeys: (string | null)[] = [];
  mswServer.use(
    http.get(HUBS_URL, () => okJson({ hubs: [buildHub()] })),
    http.post(`${HUB_API_BASE}/check-ins`, async ({ request }) => {
      sentBodies.push(await request.json());
      sentKeys.push(request.headers.get("Idempotency-Key"));
      return respond(sentBodies.length);
    }),
  );
  return { sentBodies, sentKeys };
};

const renderCheckIn = async (units: string) => {
  const user = userEvent.setup();
  renderWithRouter(<CheckInPage />, { path: "/logistics/check-in" });
  await user.type(await screen.findByLabelText("Units in this bag"), units);
  return user;
};

describe("CheckInPage", () => {
  it("counts, scans the pickup code, then checks the bag in with the new sticker", async () => {
    const { sentBodies, sentKeys } = recordCheckIns(() => okJson(checkedInBag));
    const user = userEvent.setup();
    renderWithRouter(<CheckInPage />, { path: "/logistics/check-in" });

    expect(await screen.findByText(/Enter how many units/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Scan with camera" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Camera view for scanning")).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Units in this bag"), "3");
    await typeCode(user, PICKUP_LABEL, "7k2m-9qab");

    expect(screen.getByText("7K2M9QAB")).toBeInTheDocument();
    expect(screen.getByLabelText("Units in this bag")).toBeDisabled();
    expect(sentBodies).toEqual([]);
    await typeCode(user, STICKER_LABEL, "BT4410ABCD");

    expect(await screen.findByText("Kathmandu Knits checked in")).toBeInTheDocument();
    expect(screen.getByText("3 units, all there. Sticker BT4410ABCD.")).toBeInTheDocument();
    expect(sentBodies).toEqual([
      { hubId: "hub-1", code: "7K2M9QAB", countedUnits: 3, bagTagCode: "BT4410ABCD" },
    ]);
    expect(sentKeys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(screen.getByLabelText(PICKUP_LABEL)).toBeInTheDocument();
    expect(screen.getByLabelText("Units in this bag")).toHaveValue(null);
  });

  it("announces which shelf the bag goes on until the next scan", async () => {
    recordCheckIns(() =>
      okJson({
        ...checkedInBag,
        shelf: {
          isInUse: true,
          isBagWaitingToPack: true,
          spotNumber: 4,
          bagsAtHub: 2,
          bagsExpected: 3,
        },
      }),
    );
    const user = await renderCheckIn("3");

    await typeCode(user, PICKUP_LABEL, "BT4410ABCD");

    const instruction = await screen.findByText("Put it on shelf 4. 2 of 3 bags are here.");
    expect(instruction.closest('[role="status"]')).not.toBeNull();
    expect(
      screen.getByText("3 units, all there. Sticker BT4410ABCD. Shelf 4."),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText("Units in this bag"), "1");
    await typeCode(user, PICKUP_LABEL, "7K2M9QAB");
    expect(screen.queryByText(/Put it on shelf 4/)).not.toBeInTheDocument();
  });

  it("says to keep the bags together when no shelf spot is free", async () => {
    recordCheckIns(() =>
      okJson({
        ...checkedInBag,
        shelf: {
          isInUse: true,
          isBagWaitingToPack: true,
          spotNumber: null,
          bagsAtHub: 1,
          bagsExpected: 2,
        },
      }),
    );
    const user = await renderCheckIn("3");

    await typeCode(user, PICKUP_LABEL, "BT4410ABCD");

    expect(
      await screen.findByText("No shelf spot is free. Keep this bag with the order's other bags."),
    ).toBeInTheDocument();
  });

  it("checks an already stickered bag in from one scan and flags a short count", async () => {
    const { sentBodies } = recordCheckIns(() =>
      okJson({ ...checkedInBag, countedUnits: 2, hasCountMismatch: true }),
    );
    const user = await renderCheckIn("2");

    await typeCode(user, PICKUP_LABEL, "BT4410ABCD");

    expect(await screen.findByText(/Counted 2 of 3 units/)).toBeInTheDocument();
    expect(sentBodies).toEqual([{ hubId: "hub-1", code: "BT4410ABCD", countedUnits: 2 }]);
  });

  it("keeps the count and pickup code when a sticker is refused", async () => {
    const { sentBodies, sentKeys } = recordCheckIns((attempt) =>
      attempt === 1
        ? refusal("BAG_TAG_ALREADY_USED", "This sticker is already on another bag.")
        : okJson(checkedInBag),
    );
    const user = await renderCheckIn("3");
    await typeCode(user, PICKUP_LABEL, "7K2M9QAB");

    await typeCode(user, STICKER_LABEL, "BT9999ZZZZ");

    expect(await screen.findByRole("alert")).toHaveTextContent("already on another bag");
    expect(screen.getByText("7K2M9QAB")).toBeInTheDocument();
    expect(screen.getByLabelText("Units in this bag")).toHaveValue(3);
    await typeCode(user, STICKER_LABEL, "BT4410ABCD");
    expect(await screen.findByText("Kathmandu Knits checked in")).toBeInTheDocument();
    expect(sentBodies).toHaveLength(2);
    expect(sentKeys[0]).not.toBe(sentKeys[1]);
  });

  it("goes back to the pickup scan after any other refusal", async () => {
    recordCheckIns(() => refusal("PICKUP_FOR_ANOTHER_HUB", "This bag belongs to a different hub."));
    const user = await renderCheckIn("1");
    await typeCode(user, PICKUP_LABEL, "7K2M9QAB");

    await typeCode(user, STICKER_LABEL, "BT4410ABCD");

    expect(await screen.findByText("This bag belongs to a different hub.")).toBeInTheDocument();
    expect(screen.getByLabelText(PICKUP_LABEL)).toBeInTheDocument();
    expect(screen.queryByText("7K2M9QAB")).not.toBeInTheDocument();
  });

  it("hints at a wrong or invalid scan and lets staff start the bag again", async () => {
    const { sentBodies } = recordCheckIns(() => okJson(checkedInBag));
    const user = await renderCheckIn("1");

    await typeCode(user, PICKUP_LABEL, "NOPE");
    expect(screen.getByRole("alert")).toHaveTextContent("isn't an Outfiqe sticker or pickup code");
    await typeCode(user, PICKUP_LABEL, "7K2M9QAB");
    await typeCode(user, STICKER_LABEL, "7K2M9QAB");
    expect(screen.getByRole("alert")).toHaveTextContent("That's a pickup code.");
    await user.click(screen.getByRole("button", { name: "Start this bag again" }));

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByLabelText(PICKUP_LABEL)).toBeInTheDocument();
    expect(sentBodies).toEqual([]);
  });
});

describe("HandoverPage", () => {
  it("hands a scanned parcel over and lists refused ones with the reason", async () => {
    let scanCount = 0;
    mswServer.use(
      http.get(HUBS_URL, () => okJson({ hubs: [buildHub()] })),
      http.post(`${HUB_API_BASE}/handovers`, () => {
        scanCount += 1;
        return scanCount === 1
          ? okJson({
              shipmentId: "shipment-1",
              trackingCode: "OFQ7K2M9QAB",
              status: "HANDED_TO_PARTNER",
            })
          : HttpResponse.json(
              {
                success: false,
                code: "PARCEL_NOT_BOOKED",
                message: "Book this parcel with the partner first.",
              },
              { status: 409 },
            );
      }),
    );
    const user = userEvent.setup();
    renderWithRouter(<HandoverPage />, { path: "/logistics/handover" });

    await typeCode(user, "Parcel code", "OFQ7K2M9QAB");
    expect(await screen.findByText("OFQ-7K2M-9QAB")).toBeInTheDocument();
    await typeCode(user, "Parcel code", "OFQ0000AAAA");
    await waitFor(() =>
      expect(screen.getByText("Book this parcel with the partner first.")).toBeInTheDocument(),
    );
  });
});
