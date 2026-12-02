import { Toaster } from "@outfiqe/design-system";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mswServer } from "@test/integration/msw/server";
import {
  failureEnvelope,
  LOCATION_API_BASE,
  locationChild,
  locationView,
  okEnvelope,
  ROOT_PARENT_KEY,
  stubManagedLocationChildren,
} from "@test/locationApiMock";
import { grantOnlyPlatformPermissions } from "@test/platformPermissionsMock";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";

import { LocationsPage } from "./LocationsPage";

const BAGMATI = locationChild({ id: "province-bagmati", shortName: "Bagmati" });
const LALITPUR = locationChild({
  id: "district-lalitpur",
  level: "DISTRICT",
  shortName: "Lalitpur",
  name: "Lalitpur",
});
const GODAWARI = locationChild({
  id: "municipality-godawari",
  level: "MUNICIPALITY",
  shortName: "Godawari",
  name: "Godawari Municipality",
});
const JAWALAKHEL = locationChild({
  id: "area-jawalakhel",
  level: "AREA",
  shortName: "Jawalakhel",
  name: "Jawalakhel",
  hasChildren: false,
});

const areaView = (id: string, shortName: string) =>
  locationView({ id, level: "AREA", name: shortName, shortName, label: `${shortName}, Lalitpur` });

const TREE_UNDER_GODAWARI = {
  [ROOT_PARENT_KEY]: [BAGMATI],
  [BAGMATI.id]: [LALITPUR],
  [LALITPUR.id]: [GODAWARI],
  [GODAWARI.id]: [JAWALAKHEL],
};

const wrapper = ({ children }: { children: ReactNode }) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster />
    </QueryClientProvider>
  );
};

const renderPage = () => render(<LocationsPage />, { wrapper });

const openGodawari = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole("button", { name: "Open Bagmati" }));
  await user.click(await screen.findByRole("button", { name: "Open Lalitpur" }));
  await user.click(await screen.findByRole("button", { name: "Open Godawari" }));
};

describe("LocationsPage", () => {
  it("browses from the provinces down to a municipality and shows where you are", async () => {
    stubManagedLocationChildren(() => TREE_UNDER_GODAWARI);
    const user = userEvent.setup();
    renderPage();

    await openGodawari(user);

    expect(await screen.findByText("Jawalakhel")).toBeInTheDocument();
    const breadcrumb = screen.getByRole("navigation", { name: "Where you are in the list" });
    expect(within(breadcrumb).getByText("Godawari")).toHaveAttribute("aria-current", "page");

    await user.click(within(breadcrumb).getByRole("button", { name: "All provinces" }));
    expect(await screen.findByText("Bagmati")).toBeInTheDocument();
  });

  it("marks official places read-only and offers no add area at the top level", async () => {
    stubManagedLocationChildren(() => TREE_UNDER_GODAWARI);
    renderPage();

    expect(await screen.findByText("Official, read-only")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Rename/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add area" })).not.toBeInTheDocument();
  });

  it("says so when a municipality has no areas yet", async () => {
    stubManagedLocationChildren(() => ({ ...TREE_UNDER_GODAWARI, [GODAWARI.id]: [] }));
    const user = userEvent.setup();
    renderPage();

    await openGodawari(user);

    expect(await screen.findByText("No areas have been added here yet.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add area" })).toBeInTheDocument();
  });

  it("offers a retry when a list fails to load", async () => {
    mswServer.use(
      http.get(`${LOCATION_API_BASE}/locations/manage`, () => failureEnvelope("Server error", 500)),
    );
    renderPage();

    expect(await screen.findByText("Couldn't load this list.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("adds an area under the open municipality and shows a success toast", async () => {
    let areas = [JAWALAKHEL];
    let createBody: unknown;
    stubManagedLocationChildren(() => ({ ...TREE_UNDER_GODAWARI, [GODAWARI.id]: areas }));
    mswServer.use(
      http.post(`${LOCATION_API_BASE}/locations`, async ({ request }) => {
        createBody = await request.json();
        areas = [
          ...areas,
          locationChild({
            id: "area-kupondole",
            level: "AREA",
            shortName: "Kupondole",
            hasChildren: false,
          }),
        ];
        return okEnvelope(areaView("area-kupondole", "Kupondole"));
      }),
    );
    const user = userEvent.setup();
    renderPage();

    await openGodawari(user);
    await user.click(await screen.findByRole("button", { name: "Add area" }));
    const dialog = await screen.findByRole("dialog", { name: "Add an area in Godawari" });
    await user.type(within(dialog).getByLabelText("Area name"), "Kupondole");
    await user.click(within(dialog).getByRole("button", { name: "Add area" }));

    await waitFor(() => expect(createBody).toEqual({ parentId: GODAWARI.id, name: "Kupondole" }));
    expect(await screen.findByText("Area added.")).toBeInTheDocument();
    expect(await screen.findByText("Kupondole")).toBeInTheDocument();
  });

  it("asks for a name before adding and sends nothing when it is blank", async () => {
    stubManagedLocationChildren(() => TREE_UNDER_GODAWARI);
    let wasCreateRequested = false;
    mswServer.use(
      http.post(`${LOCATION_API_BASE}/locations`, () => {
        wasCreateRequested = true;
        return okEnvelope({});
      }),
    );
    const user = userEvent.setup();
    renderPage();

    await openGodawari(user);
    await user.click(await screen.findByRole("button", { name: "Add area" }));
    const dialog = await screen.findByRole("dialog", { name: "Add an area in Godawari" });
    await user.click(within(dialog).getByRole("button", { name: "Add area" }));

    expect(await within(dialog).findByText("Enter a name for the area.")).toBeInTheDocument();
    expect(wasCreateRequested).toBe(false);
  });

  it("shows the server's reason when the area name is taken", async () => {
    stubManagedLocationChildren(() => TREE_UNDER_GODAWARI);
    mswServer.use(
      http.post(`${LOCATION_API_BASE}/locations`, () =>
        failureEnvelope("An area with this name already exists here.", 409),
      ),
    );
    const user = userEvent.setup();
    renderPage();

    await openGodawari(user);
    await user.click(await screen.findByRole("button", { name: "Add area" }));
    const dialog = await screen.findByRole("dialog", { name: "Add an area in Godawari" });
    await user.type(within(dialog).getByLabelText("Area name"), "Jawalakhel");
    await user.click(within(dialog).getByRole("button", { name: "Add area" }));

    expect(
      (await screen.findAllByText("An area with this name already exists here.")).length,
    ).toBeGreaterThan(0);
  });

  it("renames an area", async () => {
    stubManagedLocationChildren(() => TREE_UNDER_GODAWARI);
    let renameBody: unknown;
    mswServer.use(
      http.patch(`${LOCATION_API_BASE}/locations/${JAWALAKHEL.id}`, async ({ request }) => {
        renameBody = await request.json();
        return okEnvelope(areaView(JAWALAKHEL.id, "Jawalakhel"));
      }),
    );
    const user = userEvent.setup();
    renderPage();

    await openGodawari(user);
    await user.click(await screen.findByRole("button", { name: "Rename Jawalakhel" }));
    const dialog = await screen.findByRole("dialog", { name: "Rename Jawalakhel" });
    const nameField = within(dialog).getByLabelText("Area name");
    expect(nameField).toHaveValue("Jawalakhel");
    await user.clear(nameField);
    await user.type(nameField, "Jawalakhel Chowk");
    await user.click(within(dialog).getByRole("button", { name: "Save name" }));

    await waitFor(() => expect(renameBody).toEqual({ name: "Jawalakhel Chowk" }));
    expect(await screen.findByText("Area renamed.")).toBeInTheDocument();
  });

  it("deactivates an area only after confirming, then offers to reactivate it", async () => {
    let jawalakhel = JAWALAKHEL;
    stubManagedLocationChildren(() => ({ ...TREE_UNDER_GODAWARI, [GODAWARI.id]: [jawalakhel] }));
    const updateBodies: unknown[] = [];
    mswServer.use(
      http.patch(`${LOCATION_API_BASE}/locations/${JAWALAKHEL.id}`, async ({ request }) => {
        updateBodies.push(await request.json());
        jawalakhel = { ...jawalakhel, isActive: !jawalakhel.isActive };
        return okEnvelope(areaView(JAWALAKHEL.id, "Jawalakhel"));
      }),
    );
    const user = userEvent.setup();
    renderPage();

    await openGodawari(user);
    await user.click(await screen.findByRole("button", { name: "Deactivate Jawalakhel" }));
    expect(updateBodies).toEqual([]);

    const dialog = await screen.findByRole("dialog", { name: "Deactivate area" });
    await user.click(within(dialog).getByRole("button", { name: "Deactivate" }));

    expect(await screen.findByText("Area deactivated.")).toBeInTheDocument();
    expect(updateBodies).toEqual([{ isActive: false }]);
    expect(await screen.findByText("Inactive")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reactivate Jawalakhel" }));

    expect(await screen.findByText("Area reactivated.")).toBeInTheDocument();
    expect(updateBodies).toEqual([{ isActive: false }, { isActive: true }]);
    await waitFor(() => expect(screen.queryByText("Inactive")).not.toBeInTheDocument());
  });

  it("lists a deactivated area dimmed with Reactivate even after leaving and returning", async () => {
    const deactivatedJawalakhel = locationChild({ ...JAWALAKHEL, isActive: false });
    stubManagedLocationChildren(() => ({
      ...TREE_UNDER_GODAWARI,
      [GODAWARI.id]: [deactivatedJawalakhel],
    }));
    const user = userEvent.setup();
    renderPage();

    await openGodawari(user);

    expect(await screen.findByText("Inactive")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reactivate Jawalakhel" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open Jawalakhel" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Deactivate Jawalakhel" })).not.toBeInTheDocument();
  });

  it("shows the server's reason when deactivating fails", async () => {
    stubManagedLocationChildren(() => TREE_UNDER_GODAWARI);
    mswServer.use(
      http.patch(`${LOCATION_API_BASE}/locations/${JAWALAKHEL.id}`, () =>
        failureEnvelope("Location not found.", 404),
      ),
    );
    const user = userEvent.setup();
    renderPage();

    await openGodawari(user);
    await user.click(await screen.findByRole("button", { name: "Deactivate Jawalakhel" }));
    const dialog = await screen.findByRole("dialog", { name: "Deactivate area" });
    await user.click(within(dialog).getByRole("button", { name: "Deactivate" }));

    expect(await screen.findByText("Location not found.")).toBeInTheDocument();
    expect(screen.queryByText("Inactive")).not.toBeInTheDocument();
  });

  it("hides every write action from someone who can only read orders", async () => {
    grantOnlyPlatformPermissions("platform:orders:read");
    stubManagedLocationChildren(() => TREE_UNDER_GODAWARI);
    const user = userEvent.setup();
    renderPage();

    await openGodawari(user);

    expect(await screen.findByText("Jawalakhel")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add area" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Rename Jawalakhel" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Deactivate Jawalakhel" })).not.toBeInTheDocument();
  });
  describe("delivery switch", () => {
    const BLOCKED_GODAWARI = locationChild({ ...GODAWARI, isDeliverable: false });
    const patchRecorder = (locationId: string, onChange: (body: unknown) => void) =>
      http.patch(`${LOCATION_API_BASE}/locations/${locationId}`, async ({ request }) => {
        onChange(await request.json());
        return okEnvelope(areaView(locationId, "Godawari"));
      });

    it("turns a city off immediately and shows the new state", async () => {
      let godawari = GODAWARI;
      stubManagedLocationChildren(() => ({ ...TREE_UNDER_GODAWARI, [LALITPUR.id]: [godawari] }));
      const sentBodies: unknown[] = [];
      mswServer.use(
        patchRecorder(GODAWARI.id, (body) => {
          sentBodies.push(body);
          godawari = locationChild({ ...godawari, isDeliveryEnabled: false, isDeliverable: false });
        }),
      );
      const user = userEvent.setup();
      renderPage();

      await user.click(await screen.findByRole("button", { name: "Open Bagmati" }));
      await user.click(await screen.findByRole("button", { name: "Open Lalitpur" }));
      expect(await screen.findByText("Delivery on")).toBeInTheDocument();
      await user.click(screen.getByRole("switch", { name: "Delivery in Godawari" }));

      await waitFor(() => expect(sentBodies).toEqual([{ isDeliveryEnabled: false }]));
      expect(await screen.findByText("Delivery turned off for Godawari.")).toBeInTheDocument();
      expect(await screen.findByText("Delivery off")).toBeInTheDocument();
    });

    it("asks for confirmation before turning a province off", async () => {
      let bagmati = BAGMATI;
      stubManagedLocationChildren(() => ({ ...TREE_UNDER_GODAWARI, [ROOT_PARENT_KEY]: [bagmati] }));
      const sentBodies: unknown[] = [];
      mswServer.use(
        patchRecorder(BAGMATI.id, (body) => {
          sentBodies.push(body);
          bagmati = locationChild({ ...bagmati, isDeliveryEnabled: false, isDeliverable: false });
        }),
      );
      const user = userEvent.setup();
      renderPage();

      await user.click(await screen.findByRole("switch", { name: "Delivery in Bagmati" }));
      expect(sentBodies).toEqual([]);

      const dialog = await screen.findByRole("dialog", {
        name: "Turn delivery off for this province",
      });
      expect(within(dialog).getByText(/any city in it/)).toBeInTheDocument();
      await user.click(within(dialog).getByRole("button", { name: "Turn delivery off" }));

      await waitFor(() => expect(sentBodies).toEqual([{ isDeliveryEnabled: false }]));
      expect(await screen.findByText("Delivery off")).toBeInTheDocument();
    });

    it("sends nothing when the province confirmation is cancelled", async () => {
      stubManagedLocationChildren(() => TREE_UNDER_GODAWARI);
      const sentBodies: unknown[] = [];
      mswServer.use(patchRecorder(BAGMATI.id, (body) => sentBodies.push(body)));
      const user = userEvent.setup();
      renderPage();

      await user.click(await screen.findByRole("switch", { name: "Delivery in Bagmati" }));
      const dialog = await screen.findByRole("dialog", {
        name: "Turn delivery off for this province",
      });
      await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(sentBodies).toEqual([]);
    });

    it("explains that a city is off because its province is off", async () => {
      const switchedOffBagmati = locationChild({
        ...BAGMATI,
        isDeliveryEnabled: false,
        isDeliverable: false,
      });
      stubManagedLocationChildren(() => ({
        [ROOT_PARENT_KEY]: [switchedOffBagmati],
        [BAGMATI.id]: [locationChild({ ...LALITPUR, isDeliverable: false })],
        [LALITPUR.id]: [BLOCKED_GODAWARI],
      }));
      const user = userEvent.setup();
      renderPage();

      await user.click(await screen.findByRole("button", { name: "Open Bagmati" }));
      await user.click(await screen.findByRole("button", { name: "Open Lalitpur" }));

      expect(await screen.findByText("Off because Bagmati is off")).toBeInTheDocument();
      expect(screen.getByRole("switch", { name: "Delivery in Godawari" })).toBeChecked();
    });

    it("shows the server's reason when the switch fails", async () => {
      stubManagedLocationChildren(() => TREE_UNDER_GODAWARI);
      mswServer.use(
        http.patch(`${LOCATION_API_BASE}/locations/${LALITPUR.id}`, () =>
          failureEnvelope("Location not found.", 404),
        ),
      );
      const user = userEvent.setup();
      renderPage();

      await user.click(await screen.findByRole("button", { name: "Open Bagmati" }));
      await user.click(await screen.findByRole("switch", { name: "Delivery in Lalitpur" }));

      expect(await screen.findByText("Location not found.")).toBeInTheDocument();
      expect(screen.getByRole("switch", { name: "Delivery in Lalitpur" })).toBeChecked();
    });

    it("shows the state without a switch to someone who can only read orders", async () => {
      grantOnlyPlatformPermissions("platform:orders:read");
      stubManagedLocationChildren(() => TREE_UNDER_GODAWARI);
      renderPage();

      expect(await screen.findByText("Delivery on")).toBeInTheDocument();
      expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    });
  });
});
