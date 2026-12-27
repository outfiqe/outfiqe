import { Toaster } from "@outfiqe/design-system";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mswServer } from "@test/integration/msw/server";
import { locationView, stubLocationSearch } from "@test/locationApiMock";
import {
  grantEveryPlatformPermission,
  grantOnlyPlatformPermissions,
} from "@test/platformPermissionsMock";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { HubsPage } from "./HubsPage";

const API_BASE = "http://localhost:3000/api";
const HUBS_URL = `${API_BASE}/logistics/admin/hubs`;

const hub = (overrides: Record<string, unknown> = {}) => ({
  id: "hub-1",
  name: "Kathmandu Hub",
  countryCode: "NP",
  address: "Teku Road",
  city: "Kathmandu",
  phone: "+9779812345678",
  timeZone: "Asia/Kathmandu",
  workingDays: [0, 1, 2, 3, 4, 5],
  openTime: "09:00",
  closeTime: "19:00",
  pickupRoundTimes: ["11:00", "15:00"],
  readyCutoffMinutes: 60,
  partnerCollectionTime: "17:30",
  isActive: true,
  shelfSpotCount: 0,
  pickupCoverage: [
    {
      locationId: "municipality-godawari",
      label: "Godawari, Lalitpur",
      level: "MUNICIPALITY",
      isExcluded: false,
    },
  ],
  ...overrides,
});

const GODAWARI_VIEW = locationView({
  id: "municipality-godawari",
  level: "MUNICIPALITY",
  shortName: "Godawari",
  label: "Godawari, Lalitpur",
});
const JAWALAKHEL_VIEW = locationView({
  id: "area-jawalakhel",
  level: "AREA",
  name: "Jawalakhel",
  shortName: "Jawalakhel",
  label: "Jawalakhel, Lalitpur",
});

const okJson = (data: unknown, status = 200) =>
  HttpResponse.json({ success: true, message: "ok", data }, { status });

const renderPage = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster />
    </QueryClientProvider>
  );
  return render(<HubsPage />, { wrapper });
};

afterEach(() => {
  grantEveryPlatformPermission();
});

describe("HubsPage", () => {
  it("lists hubs with their schedule and pickup areas", async () => {
    mswServer.use(http.get(HUBS_URL, () => okJson({ hubs: [hub()] })));
    renderPage();

    expect(await screen.findByText("Kathmandu Hub")).toBeInTheDocument();
    expect(screen.getByText("Open")).toBeInTheDocument();
    expect(screen.getByText("Godawari, Lalitpur")).toBeInTheDocument();
    expect(
      screen.getByText(/Sun, Mon, Tue, Wed, Thu, Fri · 09:00–19:00 \(Asia\/Kathmandu\)/),
    ).toBeInTheDocument();
  });

  it("shows how many shelf spots a hub has only when it uses them", async () => {
    mswServer.use(
      http.get(HUBS_URL, () =>
        okJson({
          hubs: [hub({ shelfSpotCount: 24 }), hub({ id: "hub-2", name: "Pokhara Hub" })],
        }),
      ),
    );
    renderPage();

    expect(await screen.findByText("Pokhara Hub")).toBeInTheDocument();
    expect(screen.getAllByText(/Shelf spots:/)).toHaveLength(1);
    expect(screen.getByText("Shelf spots: 24")).toBeInTheDocument();
  });

  it("shows the empty state when there are no hubs", async () => {
    mswServer.use(http.get(HUBS_URL, () => okJson({ hubs: [] })));
    renderPage();

    expect(await screen.findByText("No hubs yet.")).toBeInTheDocument();
  });

  it("adds a hub from the form", async () => {
    let createdBody: unknown;
    mswServer.use(
      http.get(HUBS_URL, () => okJson({ hubs: [] })),
      http.post(HUBS_URL, async ({ request }) => {
        createdBody = await request.json();
        return okJson(hub(), 201);
      }),
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Add hub" }));
    await user.type(screen.getByLabelText("Hub name"), "Kathmandu Hub");
    await user.type(screen.getByLabelText("Address"), "Teku Road");
    await user.type(screen.getByLabelText("City"), "Kathmandu");
    await user.type(screen.getByLabelText("Phone"), "9812345678");
    await user.clear(screen.getByLabelText("Shelf spots"));
    await user.type(screen.getByLabelText("Shelf spots"), "12");
    await user.click(screen.getByRole("button", { name: "Save hub" }));

    await waitFor(() =>
      expect(createdBody).toEqual({
        name: "Kathmandu Hub",
        countryCode: "NP",
        address: "Teku Road",
        city: "Kathmandu",
        phone: "9812345678",
        timeZone: "Asia/Kathmandu",
        workingDays: [0, 1, 2, 3, 4, 5],
        openTime: "09:00",
        closeTime: "19:00",
        pickupRoundTimes: ["11:00", "15:00"],
        readyCutoffMinutes: 60,
        partnerCollectionTime: "17:30",
        shelfSpotCount: 12,
        isActive: true,
      }),
    );
    expect(await screen.findByText("Hub added.")).toBeInTheDocument();
  });

  it("saves the pickup areas chosen for a hub, including a place switched off inside one", async () => {
    let savedBody: unknown;
    stubLocationSearch([GODAWARI_VIEW, JAWALAKHEL_VIEW]);
    mswServer.use(
      http.get(HUBS_URL, () => okJson({ hubs: [hub({ pickupCoverage: [] })] })),
      http.put(`${HUBS_URL}/hub-1/pickup-coverage`, async ({ request }) => {
        savedBody = await request.json();
        return okJson({ hub: hub(), gaps: [] });
      }),
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Pickup areas" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Search places"), "godawari");
    await user.click(await within(dialog).findByRole("checkbox", { name: "Godawari, Lalitpur" }));
    await user.click(within(dialog).getByRole("checkbox", { name: "Jawalakhel, Lalitpur" }));
    await user.click(within(dialog).getByRole("switch", { name: "Exclude Jawalakhel, Lalitpur" }));
    await user.click(within(dialog).getByRole("button", { name: "Save pickup areas" }));

    await waitFor(() =>
      expect(savedBody).toEqual({
        rules: [
          { locationId: GODAWARI_VIEW.id, isExcluded: false },
          { locationId: JAWALAKHEL_VIEW.id, isExcluded: true },
        ],
      }),
    );
    expect(await screen.findByText("Pickup areas saved.")).toBeInTheDocument();
  });

  it("starts the editor from the hub's saved pickup rules", async () => {
    mswServer.use(http.get(HUBS_URL, () => okJson({ hubs: [hub()] })));
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Pickup areas" }));
    const dialog = await screen.findByRole("dialog");

    const chosenPlaces = within(dialog).getByRole("list", { name: "Chosen places" });
    expect(within(chosenPlaces).getByText("Godawari, Lalitpur")).toBeInTheDocument();
    expect(
      within(dialog).getByRole("switch", { name: "Exclude Godawari, Lalitpur" }),
    ).not.toBeChecked();
  });

  it("shows the server's reason when the pickup rules are refused", async () => {
    mswServer.use(
      http.get(HUBS_URL, () => okJson({ hubs: [hub()] })),
      http.put(`${HUBS_URL}/hub-1/pickup-coverage`, () =>
        HttpResponse.json(
          { success: false, message: "A place can only be excluded inside a covered area." },
          { status: 422 },
        ),
      ),
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Pickup areas" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Save pickup areas" }));

    expect(
      await within(dialog).findByText("A place can only be excluded inside a covered area."),
    ).toBeInTheDocument();
  });

  it("hides the changes for someone who can only view logistics", async () => {
    grantOnlyPlatformPermissions("platform:logistics:read");
    mswServer.use(http.get(HUBS_URL, () => okJson({ hubs: [hub()] })));
    renderPage();

    expect(await screen.findByText("Kathmandu Hub")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add hub" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });
});
