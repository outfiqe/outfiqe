import { Toaster } from "@outfiqe/design-system";
import { mswServer } from "@test/integration/msw/server";
import { locationView, stubLocationSearch } from "@test/locationApiMock";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { describe, expect, it } from "vitest";

import { buildHub, HUBS_URL, LOGISTICS_API_BASE, okJson } from "../../testing/logisticsFixtures";
import { PartnerDetailPage } from "./PartnerDetailPage";
import { PartnersPage } from "./PartnersPage";

const PARTNERS_URL = `${LOGISTICS_API_BASE}/partners`;

const buildPartner = (overrides: Record<string, unknown> = {}) => ({
  id: "partner-1",
  code: "valley",
  name: "Valley Courier",
  countryCode: "NP",
  adapterKey: "MANUAL",
  isActive: true,
  supportsBooking: false,
  supportsWebhooks: false,
  supportsPolling: false,
  supportsCod: true,
  supportsCodAmountUpdate: false,
  supportsCancel: false,
  webhookVerification: "NONE",
  referencePattern: null,
  codRemittanceDays: 7,
  trackingUrlTemplate: null,
  standardParcelFee: null,
  webhookUrl: null,
  accounts: [
    {
      hubId: "hub-1",
      hubName: "Kathmandu Hub",
      merchantAccountRef: "OUTFIQE-01",
      pickupPointRef: null,
      credentialsKey: null,
      credentials: {
        hasApiKey: false,
        hasBaseUrl: false,
        hasWebhookSecret: false,
        hasPreviousWebhookSecret: false,
      },
      isActive: true,
    },
  ],
  coverage: [],
  statusMappings: [{ rawStatus: "DELIVERED", canonicalCode: "DELIVERED", reasonCode: null }],
  ...overrides,
});

const GODAWARI_VIEW = locationView({
  id: "municipality-godawari",
  level: "MUNICIPALITY",
  shortName: "Godawari",
  label: "Godawari, Lalitpur",
});

const SAVED_GODAWARI_RULE = {
  hubId: "hub-1",
  locationId: GODAWARI_VIEW.id,
  label: GODAWARI_VIEW.label,
  level: "MUNICIPALITY",
  isExcluded: false,
  priority: 2,
};

const PRICED_BUT_UNSERVED_GAP = {
  kind: "PRICED_BUT_UNSERVED",
  locationId: "municipality-bhaktapur",
  hubId: null,
  brandId: null,
  label: "Bhaktapur",
  detail: "This area has a delivery price, but no active hub has a delivery partner covering it.",
};

const EXPECTED_COVERAGE_BODY = {
  hubId: "hub-1",
  rules: [{ locationId: GODAWARI_VIEW.id, isExcluded: false, priority: 3 }],
};

const chooseGodawariCoverage = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole("button", { name: "Edit coverage" }));
  const dialog = await screen.findByRole("dialog");
  await user.type(within(dialog).getByLabelText("Search places"), "godawari");
  await user.click(await within(dialog).findByRole("checkbox", { name: "Godawari, Lalitpur" }));
  const priorityField = within(dialog).getByLabelText("Priority for Godawari, Lalitpur");
  await user.clear(priorityField);
  await user.type(priorityField, "3");
};

describe("PartnersPage", () => {
  it("shows an empty state and adds a manual partner", async () => {
    let createdBody: unknown;
    mswServer.use(
      http.get(PARTNERS_URL, () => okJson({ partners: [] })),
      http.post(PARTNERS_URL, async ({ request }) => {
        createdBody = await request.json();
        return okJson(buildPartner(), 201);
      }),
    );
    const user = userEvent.setup();
    renderWithRouter(
      <>
        <PartnersPage />
        <Toaster />
      </>,
      { path: "/logistics/partners" },
    );

    expect(await screen.findByText(/No delivery partners yet/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add partner" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Name"), "Valley Courier");
    await user.type(within(dialog).getByLabelText("Short code"), "valley");
    await user.click(within(dialog).getByRole("button", { name: "Save partner" }));

    await waitFor(() =>
      expect(createdBody).toMatchObject({
        code: "valley",
        name: "Valley Courier",
        countryCode: "NP",
        adapterKey: "MANUAL",
        supportsCod: true,
        webhookVerification: "NONE",
        referencePattern: null,
      }),
    );
  });

  it("saves the usual fee per parcel, and leaves it empty when none is typed", async () => {
    const createdBodies: unknown[] = [];
    mswServer.use(
      http.get(PARTNERS_URL, () => okJson({ partners: [] })),
      http.post(PARTNERS_URL, async ({ request }) => {
        createdBodies.push(await request.json());
        return okJson(buildPartner(), 201);
      }),
    );
    const user = userEvent.setup();
    renderWithRouter(<PartnersPage />, { path: "/logistics/partners" });

    await user.click(await screen.findByRole("button", { name: "Add partner" }));
    let dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Name"), "Valley Courier");
    await user.type(within(dialog).getByLabelText("Short code"), "valley");
    await user.type(
      within(dialog).getByLabelText("Usual fee per parcel, in rupees (optional)"),
      "150",
    );
    await user.click(within(dialog).getByRole("button", { name: "Save partner" }));
    await waitFor(() => expect(createdBodies).toHaveLength(1));

    await user.click(await screen.findByRole("button", { name: "Add partner" }));
    dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Name"), "Hill Courier");
    await user.type(within(dialog).getByLabelText("Short code"), "hill");
    await user.click(within(dialog).getByRole("button", { name: "Save partner" }));
    await waitFor(() => expect(createdBodies).toHaveLength(2));

    expect(createdBodies[0]).toMatchObject({ standardParcelFee: 150 });
    expect(createdBodies[1]).toMatchObject({ standardParcelFee: null });
  });

  it("won't save a parcel number pattern that only matches its own text", async () => {
    let createdBody: unknown;
    mswServer.use(
      http.get(PARTNERS_URL, () => okJson({ partners: [] })),
      http.post(PARTNERS_URL, async ({ request }) => {
        createdBody = await request.json();
        return okJson(buildPartner(), 201);
      }),
    );
    const user = userEvent.setup();
    renderWithRouter(<PartnersPage />, { path: "/logistics/partners" });

    await user.click(await screen.findByRole("button", { name: "Add partner" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Name"), "Delivery Sansar");
    await user.type(within(dialog).getByLabelText("Short code"), "sansar");
    const patternInput = within(dialog).getByLabelText("Their parcel number pattern (optional)");
    await user.type(patternInput, "SANSAR-");

    expect(within(dialog).getByText(/only matches that exact text/)).toBeInTheDocument();
    expect(patternInput).toHaveAttribute("aria-invalid", "true");
    expect(within(dialog).getByRole("button", { name: "Save partner" })).toBeDisabled();

    await user.type(patternInput, "\\d+");
    expect(within(dialog).queryByText(/only matches that exact text/)).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Save partner" }));

    await waitFor(() => expect(createdBody).toMatchObject({ referencePattern: "SANSAR-\\d+" }));
  });

  it("asks how a connected partner sends updates", async () => {
    let createdBody: unknown;
    mswServer.use(
      http.get(PARTNERS_URL, () => okJson({ partners: [] })),
      http.post(PARTNERS_URL, async ({ request }) => {
        createdBody = await request.json();
        return okJson(buildPartner({ adapterKey: "HTTP_JSON" }), 201);
      }),
    );
    const user = userEvent.setup();
    renderWithRouter(<PartnersPage />, { path: "/logistics/partners" });

    await user.click(await screen.findByRole("button", { name: "Add partner" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByLabelText("How they send parcel updates")).not.toBeInTheDocument();
    await user.type(within(dialog).getByLabelText("Name"), "Valley Courier");
    await user.type(within(dialog).getByLabelText("Short code"), "valley");
    expect(within(dialog).queryByText(/go in the server settings/)).not.toBeInTheDocument();
    await user.selectOptions(within(dialog).getByLabelText("Connection"), "HTTP_JSON");
    expect(within(dialog).getByText(/go in the server settings, never here/)).toBeInTheDocument();
    expect(
      within(dialog).getByText(/appears on the partner's page after you save/),
    ).toBeInTheDocument();
    await user.selectOptions(
      within(dialog).getByLabelText("How they send parcel updates"),
      "SIGNATURE",
    );
    await user.click(within(dialog).getByRole("button", { name: "Save partner" }));

    await waitFor(() =>
      expect(createdBody).toMatchObject({
        adapterKey: "HTTP_JSON",
        webhookVerification: "SIGNATURE",
      }),
    );
  });
});

describe("PartnerDetailPage", () => {
  it("shows a connected partner's update address, secrets and updates, and replays missed ones", async () => {
    let replayBody: unknown;
    const connectedPartner = buildPartner({
      adapterKey: "HTTP_JSON",
      supportsBooking: true,
      supportsWebhooks: true,
      webhookVerification: "SIGNATURE",
      webhookUrl: "https://api.outfiqe.com/api/webhooks/delivery-partners/valley",
      accounts: [
        {
          hubId: "hub-1",
          hubName: "Kathmandu Hub",
          merchantAccountRef: "OUTFIQE-01",
          pickupPointRef: null,
          credentialsKey: "VALLEY_KTM",
          credentials: {
            hasApiKey: true,
            hasBaseUrl: true,
            hasWebhookSecret: false,
            hasPreviousWebhookSecret: false,
          },
          isActive: true,
        },
      ],
    });
    mswServer.use(
      http.get(`${PARTNERS_URL}/partner-1`, () => okJson(connectedPartner)),
      http.get(HUBS_URL, () => okJson({ hubs: [buildHub()] })),
      http.get(`${PARTNERS_URL}/partner-1/webhook-receipts`, () =>
        okJson({
          items: [
            {
              id: "receipt-1",
              signatureValid: true,
              receivedAt: "2026-10-17T08:00:00.000Z",
              processedAt: "2026-10-17T08:00:01.000Z",
              processingError: null,
              eventCount: 1,
              appliedCount: 0,
              unknownCount: 1,
            },
          ],
          nextCursor: null,
        }),
      ),
      http.post(`${PARTNERS_URL}/partner-1/webhook-receipts/replay`, async ({ request }) => {
        replayBody = await request.json();
        return okJson({ replayedCount: 1 });
      }),
    );
    const user = userEvent.setup();
    renderWithRouter(
      <>
        <PartnerDetailPage partnerId="partner-1" />
        <Toaster />
      </>,
      { path: "/logistics/partners/partner-1" },
    );

    expect(
      await screen.findByText("https://api.outfiqe.com/api/webhooks/delivery-partners/valley"),
    ).toBeInTheDocument();
    expect(screen.getByText("API key: set")).toBeInTheDocument();
    expect(screen.getByText("Update secret: not set")).toBeInTheDocument();
    expect(await screen.findByText("1 with a status we don't know")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Send missed updates again" }));

    await waitFor(() =>
      expect(replayBody).toEqual({ since: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) }),
    );
  });

  it("shows when a connected partner hasn't sent any updates yet", async () => {
    mswServer.use(
      http.get(`${PARTNERS_URL}/partner-1`, () =>
        okJson(buildPartner({ adapterKey: "HTTP_JSON", webhookVerification: "NONE" })),
      ),
      http.get(HUBS_URL, () => okJson({ hubs: [buildHub()] })),
      http.get(`${PARTNERS_URL}/partner-1/webhook-receipts`, () =>
        okJson({ items: [], nextCursor: null }),
      ),
    );
    renderWithRouter(<PartnerDetailPage partnerId="partner-1" />, {
      path: "/logistics/partners/partner-1",
    });

    expect(await screen.findByText("No updates from this partner yet.")).toBeInTheDocument();
    expect(screen.getByText(/we ask them/)).toBeInTheDocument();
  });

  it("shows the places a partner delivers to from the chosen hub", async () => {
    mswServer.use(
      http.get(`${PARTNERS_URL}/partner-1`, () =>
        okJson(buildPartner({ coverage: [SAVED_GODAWARI_RULE] })),
      ),
      http.get(HUBS_URL, () => okJson({ hubs: [buildHub()] })),
    );
    renderWithRouter(<PartnerDetailPage partnerId="partner-1" />, {
      path: "/logistics/partners/partner-1",
    });

    const deliveryPlaces = await screen.findByRole("list", { name: "Delivery places" });
    expect(within(deliveryPlaces).getByText("Godawari, Lalitpur · priority 2")).toBeInTheDocument();
  });

  it("checks for gaps first and saves straight away when there are none", async () => {
    const coverageRequests: { isDryRun: boolean; body: unknown }[] = [];
    stubLocationSearch([GODAWARI_VIEW]);
    mswServer.use(
      http.get(`${PARTNERS_URL}/partner-1`, () => okJson(buildPartner())),
      http.get(HUBS_URL, () => okJson({ hubs: [buildHub()] })),
      http.put(`${PARTNERS_URL}/partner-1/coverage`, async ({ request }) => {
        const isDryRun = new URL(request.url).searchParams.get("dryRun") === "true";
        coverageRequests.push({ isDryRun, body: await request.json() });
        return okJson(isDryRun ? { gaps: [] } : { partner: buildPartner(), gaps: [] });
      }),
    );
    const user = userEvent.setup();
    renderWithRouter(
      <>
        <PartnerDetailPage partnerId="partner-1" />
        <Toaster />
      </>,
      { path: "/logistics/partners/partner-1" },
    );

    await chooseGodawariCoverage(user);
    await user.click(screen.getByRole("button", { name: "Save coverage" }));

    expect(await screen.findByText("Delivery coverage saved.")).toBeInTheDocument();
    expect(coverageRequests).toEqual([
      { isDryRun: true, body: EXPECTED_COVERAGE_BODY },
      { isDryRun: false, body: EXPECTED_COVERAGE_BODY },
    ]);
  });

  it("warns about the gaps a change leaves and only saves after Save anyway", async () => {
    const savedBodies: unknown[] = [];
    stubLocationSearch([GODAWARI_VIEW]);
    mswServer.use(
      http.get(`${PARTNERS_URL}/partner-1`, () => okJson(buildPartner())),
      http.get(HUBS_URL, () => okJson({ hubs: [buildHub()] })),
      http.put(`${PARTNERS_URL}/partner-1/coverage`, async ({ request }) => {
        const isDryRun = new URL(request.url).searchParams.get("dryRun") === "true";
        if (isDryRun) return okJson({ gaps: [PRICED_BUT_UNSERVED_GAP] });
        savedBodies.push(await request.json());
        return okJson({ partner: buildPartner(), gaps: [PRICED_BUT_UNSERVED_GAP] });
      }),
    );
    const user = userEvent.setup();
    renderWithRouter(
      <>
        <PartnerDetailPage partnerId="partner-1" />
        <Toaster />
      </>,
      { path: "/logistics/partners/partner-1" },
    );

    await chooseGodawariCoverage(user);
    await user.click(screen.getByRole("button", { name: "Save coverage" }));

    expect(await screen.findByText("Saving this leaves 1 coverage gap:")).toBeInTheDocument();
    expect(screen.getByText("Bhaktapur")).toBeInTheDocument();
    expect(savedBodies).toEqual([]);

    await user.click(screen.getByRole("button", { name: "Save anyway" }));

    expect(await screen.findByText("Delivery coverage saved.")).toBeInTheDocument();
    expect(savedBodies).toEqual([EXPECTED_COVERAGE_BODY]);
  });

  it("goes back to editing from the gap warning without saving", async () => {
    let wasSaved = false;
    stubLocationSearch([GODAWARI_VIEW]);
    mswServer.use(
      http.get(`${PARTNERS_URL}/partner-1`, () => okJson(buildPartner())),
      http.get(HUBS_URL, () => okJson({ hubs: [buildHub()] })),
      http.put(`${PARTNERS_URL}/partner-1/coverage`, ({ request }) => {
        const isDryRun = new URL(request.url).searchParams.get("dryRun") === "true";
        if (!isDryRun) wasSaved = true;
        return okJson({ gaps: [PRICED_BUT_UNSERVED_GAP] });
      }),
    );
    const user = userEvent.setup();
    renderWithRouter(<PartnerDetailPage partnerId="partner-1" />, {
      path: "/logistics/partners/partner-1",
    });

    await chooseGodawariCoverage(user);
    await user.click(screen.getByRole("button", { name: "Save coverage" }));
    await user.click(await screen.findByRole("button", { name: "Go back" }));

    expect(screen.getByRole("button", { name: "Save coverage" })).toBeInTheDocument();
    expect(wasSaved).toBe(false);
  });

  it("uploads a status sheet and lists what happened to each row", async () => {
    let importBody: unknown;
    mswServer.use(
      http.get(`${PARTNERS_URL}/partner-1`, () => okJson(buildPartner())),
      http.get(HUBS_URL, () => okJson({ hubs: [buildHub()] })),
      http.post(`${PARTNERS_URL}/partner-1/status-imports`, async ({ request }) => {
        importBody = await request.json();
        return okJson(
          {
            id: "import-1",
            partnerId: "partner-1",
            fileName: "daily.csv",
            rowCount: 2,
            appliedCount: 1,
            createdAt: "2026-10-16T08:00:00.000Z",
            rows: [
              {
                rowNumber: 2,
                partnerReference: "PX-1",
                merchantReference: null,
                rawStatus: "Delivered",
                outcome: "APPLIED",
                message: null,
              },
              {
                rowNumber: 3,
                partnerReference: "PX-9",
                merchantReference: null,
                rawStatus: "Delivered",
                outcome: "UNMATCHED_REFERENCE",
                message: "No parcel with this partner matches that reference.",
              },
            ],
          },
          201,
        );
      }),
    );
    const user = userEvent.setup();
    const { container } = renderWithRouter(<PartnerDetailPage partnerId="partner-1" />, {
      path: "/logistics/partners/partner-1",
    });

    expect(await screen.findByRole("heading", { name: "Valley Courier" })).toBeInTheDocument();
    expect(screen.getByDisplayValue("DELIVERED")).toBeInTheDocument();
    const fileInput = container.querySelector<HTMLInputElement>('input[type="file"]');
    if (!fileInput) throw new Error("The sheet upload input is missing");
    await user.upload(
      fileInput,
      new File(["Partner ID,Status,Time\nPX-1,Delivered,2026-10-16 14:30\n"], "daily.csv", {
        type: "text/csv",
      }),
    );

    expect(await screen.findByText("daily.csv: 1 of 2 rows applied")).toBeInTheDocument();
    expect(screen.getByText("No matching parcel")).toBeInTheDocument();
    expect(importBody).toEqual({
      fileName: "daily.csv",
      csv: "Partner ID,Status,Time\nPX-1,Delivered,2026-10-16 14:30\n",
    });
  });
});
