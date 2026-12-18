import {
  API_BASE,
  mockBrandWorkspace,
  respondWithData,
  respondWithError,
} from "@test/brandWorkspaceMock";
import { mswServer } from "@test/integration/msw/server";
import { locationChild, ROOT_PARENT_KEY, stubLocationChildren } from "@test/locationApiMock";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { BrandPickupLocationsPage } from "./BrandPickupLocationsPage";

const LOCATIONS_URL = `${API_BASE}/logistics/brand/pickup-locations`;
const MANAGER = ["orders:view", "pickup_locations:manage"];

const pickupLocation = (overrides: Record<string, unknown> = {}) => ({
  id: "loc-1",
  label: "Studio",
  contactName: "Asha Rai",
  contactPhone: "9800000000",
  address: "Baseni, Ward 5",
  landmark: null,
  locationId: "place-1",
  city: "Godawari, Lalitpur",
  countryCode: "NP",
  latitude: null,
  longitude: null,
  openingNote: null,
  isDefault: true,
  isCoveredByOutfiqePickup: true,
  ...overrides,
});

const serveLocations = (pickupLocations: unknown[]) =>
  mswServer.use(http.get(LOCATIONS_URL, () => respondWithData({ pickupLocations })));

const renderPage = () =>
  renderWithRouter(<BrandPickupLocationsPage />, { path: "/brand/pickup-locations" });

describe("BrandPickupLocationsPage", () => {
  it("lists each location with who hands over and whether Outfiqe collects there", async () => {
    mockBrandWorkspace({ permissionKeys: MANAGER });
    serveLocations([
      pickupLocation(),
      pickupLocation({
        id: "loc-2",
        label: "Warehouse",
        isDefault: false,
        isCoveredByOutfiqePickup: false,
      }),
    ]);
    renderPage();

    expect(await screen.findByRole("heading", { name: "Studio" })).toBeInTheDocument();
    expect(screen.getAllByText("Asha Rai · 9800000000")).toHaveLength(2);
    expect(screen.getByText("Main")).toBeInTheDocument();
    expect(screen.getByText("Outfiqe collects your orders from here.")).toBeInTheDocument();
    expect(screen.getByText(/doesn't pick up from this area yet/)).toBeInTheDocument();
  });

  it("shows a loading state while locations load", async () => {
    mockBrandWorkspace({ permissionKeys: MANAGER });
    mswServer.use(http.get(LOCATIONS_URL, () => delay("infinite")));
    renderPage();

    expect(
      await screen.findByRole("status", { name: "Loading pickup locations" }),
    ).toBeInTheDocument();
  });

  it("shows an empty line when there is no location yet", async () => {
    mockBrandWorkspace({ permissionKeys: MANAGER });
    serveLocations([]);
    renderPage();

    expect(await screen.findByText(/No pickup location yet/)).toBeInTheDocument();
  });

  it("shows an error banner when the list fails", async () => {
    mockBrandWorkspace({ permissionKeys: MANAGER });
    mswServer.use(
      http.get(LOCATIONS_URL, () =>
        HttpResponse.json({ success: false, message: "Locations are down." }, { status: 500 }),
      ),
    );
    renderPage();

    expect(await screen.findByText("Locations are down.")).toBeInTheDocument();
  });

  it("adds a location in the chosen place", async () => {
    mockBrandWorkspace({ permissionKeys: MANAGER });
    serveLocations([]);
    stubLocationChildren({
      [ROOT_PARENT_KEY]: [
        locationChild({
          id: "place-1",
          shortName: "Godawari",
          level: "MUNICIPALITY",
          hasChildren: false,
        }),
      ],
    });
    const created: unknown[] = [];
    mswServer.use(
      http.post(LOCATIONS_URL, async ({ request }) => {
        created.push(await request.json());
        return respondWithData(pickupLocation());
      }),
    );
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Add location" }));
    await userEvent.type(screen.getByLabelText("Location name"), "Studio");
    await userEvent.type(screen.getByLabelText("Contact person"), "Asha Rai");
    await userEvent.type(screen.getByLabelText("Contact phone"), "9800000000");
    await userEvent.click(await screen.findByRole("checkbox", { name: /Godawari/ }));
    await userEvent.type(screen.getByLabelText("Address"), "Baseni, Ward 5");
    await userEvent.click(screen.getByRole("button", { name: "Save location" }));

    await waitFor(() =>
      expect(created).toEqual([
        {
          label: "Studio",
          contactName: "Asha Rai",
          contactPhone: "9800000000",
          address: "Baseni, Ward 5",
          landmark: null,
          locationId: "place-1",
          latitude: null,
          longitude: null,
          openingNote: null,
        },
      ]),
    );
  });

  it("asks for a place before saving", async () => {
    mockBrandWorkspace({ permissionKeys: MANAGER });
    serveLocations([]);
    stubLocationChildren({ [ROOT_PARENT_KEY]: [] });
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Add location" }));
    await userEvent.click(screen.getByRole("button", { name: "Save location" }));

    expect(await screen.findByText("Choose where the pickup is")).toBeInTheDocument();
  });

  it("makes another location the main one", async () => {
    mockBrandWorkspace({ permissionKeys: MANAGER });
    serveLocations([pickupLocation({ id: "loc-2", label: "Warehouse", isDefault: false })]);
    const madeMain: string[] = [];
    mswServer.use(
      http.post(`${LOCATIONS_URL}/loc-2/default`, () => {
        madeMain.push("loc-2");
        return respondWithData({});
      }),
    );
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Make main" }));

    await waitFor(() => expect(madeMain).toEqual(["loc-2"]));
  });

  it("removes a location after confirming", async () => {
    mockBrandWorkspace({ permissionKeys: MANAGER });
    serveLocations([pickupLocation()]);
    const removed: string[] = [];
    mswServer.use(
      http.delete(`${LOCATIONS_URL}/loc-1`, () => {
        removed.push("loc-1");
        return respondWithData({});
      }),
    );
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(screen.getByText(/Your oldest other location becomes the main one/)).toBeInTheDocument();
    const confirmDialog = await screen.findByRole("dialog");
    await userEvent.click(within(confirmDialog).getByRole("button", { name: "Remove" }));

    await waitFor(() => expect(removed).toEqual(["loc-1"]));
  });

  it("explains a permission refusal from the server", async () => {
    mockBrandWorkspace({ permissionKeys: MANAGER });
    serveLocations([pickupLocation({ isDefault: false })]);
    mswServer.use(
      http.post(`${LOCATIONS_URL}/loc-1/default`, () =>
        respondWithError("BRAND_PERMISSION_DENIED", "Not allowed."),
      ),
    );
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Make main" }));

    expect(await screen.findByText("Your role doesn't allow you to do this.")).toBeInTheDocument();
  });

  it("says so when the role cannot manage pickup locations", async () => {
    mockBrandWorkspace({ permissionKeys: ["orders:view"] });
    renderPage();

    expect(
      await screen.findByRole("heading", { name: "You don't have access to this page" }),
    ).toBeInTheDocument();
  });
});
