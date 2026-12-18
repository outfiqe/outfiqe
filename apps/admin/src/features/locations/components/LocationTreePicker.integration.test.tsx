import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  locationChild,
  locationView,
  ROOT_PARENT_KEY,
  stubLocationChildren,
  stubLocationSearch,
} from "@test/locationApiMock";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import type { SelectedLocation } from "../api/locationsSchemas";
import { LocationTreePicker } from "./LocationTreePicker";

const BAGMATI = locationChild({ id: "province-bagmati", shortName: "Bagmati" });
const LALITPUR = locationChild({
  id: "district-lalitpur",
  level: "DISTRICT",
  shortName: "Lalitpur",
});
const GODAWARI = locationChild({
  id: "municipality-godawari",
  level: "MUNICIPALITY",
  shortName: "Godawari",
  hasChildren: false,
});

const TREE = {
  [ROOT_PARENT_KEY]: [BAGMATI],
  [BAGMATI.id]: [LALITPUR],
  [LALITPUR.id]: [GODAWARI],
};

const NO_DISABLED_LOCATION_IDS: string[] = [];

const PickerHarness = ({
  initialLocations = [],
  disabledLocationIds = NO_DISABLED_LOCATION_IDS,
}: {
  initialLocations?: SelectedLocation[];
  disabledLocationIds?: string[];
}) => {
  const [selectedLocations, setSelectedLocations] = useState(initialLocations);
  return (
    <LocationTreePicker
      selectedLocations={selectedLocations}
      onChange={setSelectedLocations}
      disabledLocationIds={disabledLocationIds}
      renderSelectionExtra={({ id }) => <span data-testid={`extra-${id}`}>extra</span>}
    />
  );
};

const renderPicker = (props: Parameters<typeof PickerHarness>[0] = {}) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <PickerHarness {...props} />
    </QueryClientProvider>,
  );
};

describe("LocationTreePicker", () => {
  it("expands level by level and shows what is ticked as a chip with its label", async () => {
    stubLocationChildren(TREE);
    const user = userEvent.setup();
    renderPicker();

    await user.click(await screen.findByRole("button", { name: "Expand Bagmati" }));
    await user.click(await screen.findByRole("button", { name: "Expand Lalitpur" }));
    await user.click(await screen.findByRole("checkbox", { name: /Godawari/ }));

    const chosenPlaces = screen.getByRole("list", { name: "Chosen places" });
    expect(within(chosenPlaces).getByText("Godawari, Lalitpur")).toBeInTheDocument();
    expect(screen.getByTestId(`extra-${GODAWARI.id}`)).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /Godawari/ })).toBeChecked();
  });

  it("lets a province or district be chosen on its own", async () => {
    stubLocationChildren(TREE);
    const user = userEvent.setup();
    renderPicker();

    await user.click(await screen.findByRole("checkbox", { name: /Bagmati/ }));

    expect(
      within(screen.getByRole("list", { name: "Chosen places" })).getByText("Bagmati"),
    ).toBeInTheDocument();
  });

  it("removes a place with its chip and unticks it in the tree", async () => {
    stubLocationChildren(TREE);
    const user = userEvent.setup();
    renderPicker({ initialLocations: [{ id: BAGMATI.id, label: "Bagmati" }] });

    expect(await screen.findByRole("checkbox", { name: /Bagmati/ })).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Remove Bagmati" }));

    expect(screen.queryByRole("list", { name: "Chosen places" })).not.toBeInTheDocument();
    expect(screen.getByText("No places chosen yet.")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /Bagmati/ })).not.toBeChecked();
  });

  it("finds a municipality by search and adds it with its full label", async () => {
    stubLocationChildren(TREE);
    stubLocationSearch([locationView()]);
    const user = userEvent.setup();
    renderPicker();

    await user.type(await screen.findByLabelText("Search places"), "Goda");
    await user.click(await screen.findByRole("checkbox", { name: "Godawari, Lalitpur" }));

    expect(
      within(screen.getByRole("list", { name: "Chosen places" })).getByText("Godawari, Lalitpur"),
    ).toBeInTheDocument();
  });

  it("asks for more letters before searching", async () => {
    stubLocationChildren(TREE);
    const user = userEvent.setup();
    renderPicker();

    await user.type(await screen.findByLabelText("Search places"), "G");

    expect(
      await screen.findByText("Type at least 2 letters to search municipalities and areas."),
    ).toBeInTheDocument();
  });

  it("says so when a search finds nothing", async () => {
    stubLocationChildren(TREE);
    stubLocationSearch([]);
    const user = userEvent.setup();
    renderPicker();

    await user.type(await screen.findByLabelText("Search places"), "Zzz");

    expect(await screen.findByText("No matching place. Try another spelling.")).toBeInTheDocument();
  });

  it("does not let a disabled place be ticked", async () => {
    stubLocationChildren(TREE);
    renderPicker({ disabledLocationIds: [BAGMATI.id] });

    expect(await screen.findByRole("checkbox", { name: /Bagmati/ })).toBeDisabled();
  });

  it("still lets a chosen place be unticked even when it is also disabled", async () => {
    stubLocationChildren(TREE);
    renderPicker({
      initialLocations: [{ id: BAGMATI.id, label: "Bagmati" }],
      disabledLocationIds: [BAGMATI.id],
    });

    expect(await screen.findByRole("checkbox", { name: /Bagmati/ })).toBeEnabled();
  });
});
