import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { locationApi } from "../api/locationApi";
import type {
  LocationChild,
  LocationCity,
  LocationSelection,
  LocationView,
} from "../schemas/locationSchemas";
import { LocationPicker } from "./LocationPicker";

vi.mock("../api/locationApi", () => ({
  locationApi: { listChildren: vi.fn(), listCities: vi.fn(), get: vi.fn() },
}));

const buildProvince = (id: string, shortName: string, isDeliverable = true): LocationChild => ({
  id,
  level: "PROVINCE",
  name: `${shortName} Province`,
  shortName,
  nameNe: null,
  hasChildren: true,
  isDeliverable,
});

const buildCity = (
  overrides: Partial<LocationCity> & Pick<LocationCity, "id" | "shortName">,
): LocationCity => ({
  name: `${overrides.shortName} Municipality`,
  label: overrides.shortName,
  districtName: "Kathmandu",
  isDeliverable: true,
  ...overrides,
});

const BAGMATI = buildProvince("province-bagmati", "Bagmati");
const KOSHI = buildProvince("province-koshi", "Koshi");
const SUDURPASHCHIM = buildProvince("province-sudurpashchim", "Sudurpashchim", false);

const KATHMANDU_CITY = buildCity({ id: "city-kathmandu", shortName: "Kathmandu" });
const GODAWARI_LALITPUR = buildCity({
  id: "city-godawari-lalitpur",
  shortName: "Godawari",
  label: "Godawari, Lalitpur",
  districtName: "Lalitpur",
});
const GODAWARI_KAILALI = buildCity({
  id: "city-godawari-kailali",
  shortName: "Godawari",
  label: "Godawari, Kailali",
  districtName: "Kailali",
});
const KAKARVITTA = buildCity({
  id: "city-kakarvitta",
  shortName: "Kakarvitta",
  isDeliverable: false,
});

const CITIES_BY_PROVINCE_ID = new Map<string, LocationCity[]>([
  [BAGMATI.id, [GODAWARI_LALITPUR, KATHMANDU_CITY, GODAWARI_KAILALI]],
  [KOSHI.id, [KAKARVITTA]],
]);

const KATHMANDU_VIEW: LocationView = {
  id: KATHMANDU_CITY.id,
  level: "MUNICIPALITY",
  name: "Kathmandu Metropolitan City",
  shortName: "Kathmandu",
  nameNe: null,
  label: "Kathmandu",
  path: [
    { id: BAGMATI.id, level: "PROVINCE", shortName: "Bagmati" },
    { id: "district-kathmandu", level: "DISTRICT", shortName: "Kathmandu" },
  ],
};

const PickerHarness = ({
  onSelect,
  initialSelection,
  limitsToDeliverablePlaces,
}: {
  onSelect: (selection: LocationSelection | null) => void;
  initialSelection: LocationSelection | null;
  limitsToDeliverablePlaces?: boolean;
}) => {
  const [selection, setSelection] = useState<LocationSelection | null>(initialSelection);
  return (
    <LocationPicker
      limitsToDeliverablePlaces={limitsToDeliverablePlaces}
      value={selection}
      onChange={(nextSelection) => {
        setSelection(nextSelection);
        onSelect(nextSelection);
      }}
    />
  );
};

const renderPicker = (
  initialSelection: LocationSelection | null = null,
  limitsToDeliverablePlaces = true,
) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onSelect = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <PickerHarness
        onSelect={onSelect}
        initialSelection={initialSelection}
        limitsToDeliverablePlaces={limitsToDeliverablePlaces}
      />
    </QueryClientProvider>,
  );
  return onSelect;
};

const chooseProvince = async (provinceName: string) => {
  const provinceSelect = await screen.findByLabelText("Province");
  await waitFor(() => expect(provinceSelect).toBeEnabled());
  await userEvent.selectOptions(provinceSelect, screen.getByRole("option", { name: provinceName }));
};

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

beforeEach(() => {
  vi.mocked(locationApi.listChildren).mockReset();
  vi.mocked(locationApi.listCities).mockReset();
  vi.mocked(locationApi.get).mockReset();
  vi.mocked(locationApi.listChildren).mockResolvedValue([BAGMATI, KOSHI, SUDURPASHCHIM]);
  vi.mocked(locationApi.listCities).mockImplementation(
    async (provinceId) => CITIES_BY_PROVINCE_ID.get(provinceId) ?? [],
  );
  vi.mocked(locationApi.get).mockResolvedValue(KATHMANDU_VIEW);
});

describe("LocationPicker", () => {
  it("keeps the city box disabled until a province is chosen", async () => {
    renderPicker();

    expect(await screen.findByLabelText("City")).toBeDisabled();
  });

  it("lists the chosen province's cities and selects the clicked one", async () => {
    const onSelect = renderPicker();

    await chooseProvince("Bagmati");
    fireEvent.focus(screen.getByLabelText("City"));
    fireEvent.click(await screen.findByRole("option", { name: /^Kathmandu/ }));

    expect(locationApi.listCities).toHaveBeenCalledWith(BAGMATI.id);
    expect(onSelect).toHaveBeenCalledWith({ locationId: KATHMANDU_CITY.id, label: "Kathmandu" });
  });

  it("filters the cities as the shopper types", async () => {
    renderPicker();

    await chooseProvince("Bagmati");
    const cityInput = screen.getByLabelText("City");
    fireEvent.focus(cityInput);
    fireEvent.change(cityInput, { target: { value: "kath" } });

    expect(await screen.findByRole("option", { name: /^Kathmandu/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /^Godawari/ })).not.toBeInTheDocument();
  });

  it("shows the district beside cities that share a short name", async () => {
    renderPicker();

    await chooseProvince("Bagmati");
    fireEvent.focus(screen.getByLabelText("City"));

    expect(await screen.findByRole("option", { name: "Godawari Lalitpur" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Godawari Kailali" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Kathmandu" })).toBeInTheDocument();
  });

  it("says when no city matches the typed text", async () => {
    renderPicker();

    await chooseProvince("Bagmati");
    const cityInput = screen.getByLabelText("City");
    fireEvent.focus(cityInput);
    fireEvent.change(cityInput, { target: { value: "zzz" } });

    expect(await screen.findByText("No matching city. Try another spelling.")).toBeInTheDocument();
  });

  it("greys out a city that is not delivered to and does not select it", async () => {
    const onSelect = renderPicker();

    await chooseProvince("Koshi");
    fireEvent.focus(screen.getByLabelText("City"));
    const undeliverableOption = await screen.findByRole("option", { name: /Kakarvitta/ });
    fireEvent.click(undeliverableOption);

    expect(undeliverableOption).toHaveTextContent("We don't deliver here yet");
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("disables a province that is not delivered to", async () => {
    renderPicker();

    expect(
      await screen.findByRole("option", { name: "Sudurpashchim (we don't deliver here yet)" }),
    ).toBeDisabled();
  });

  it("lets a brand form choose a province and city that shoppers can't get delivery to", async () => {
    const onSelect = renderPicker(null, false);

    await chooseProvince("Koshi");
    fireEvent.focus(screen.getByLabelText("City"));
    fireEvent.click(await screen.findByRole("option", { name: /^Kakarvitta/ }));

    expect(screen.getByRole("option", { name: "Sudurpashchim" })).toBeEnabled();
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ locationId: KAKARVITTA.id }));
  });

  it("explains an undeliverable province when it is the current one", async () => {
    vi.mocked(locationApi.get).mockResolvedValue({
      ...KATHMANDU_VIEW,
      path: [{ id: SUDURPASHCHIM.id, level: "PROVINCE", shortName: "Sudurpashchim" }],
    });
    renderPicker({ locationId: KATHMANDU_CITY.id, label: "Kathmandu" });

    expect(
      await screen.findByText("We don't deliver anywhere in Sudurpashchim yet."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("City")).toBeDisabled();
  });

  it("preselects the province and city of an existing value", async () => {
    renderPicker({ locationId: KATHMANDU_CITY.id, label: "Kathmandu" });

    await waitFor(() => expect(screen.getByLabelText("Province")).toHaveValue(BAGMATI.id));
    expect(screen.getByLabelText("City")).toHaveValue("Kathmandu");
    expect(locationApi.get).toHaveBeenCalledWith(KATHMANDU_CITY.id);
  });

  it("clears the value when the shopper switches to another province", async () => {
    const onSelect = renderPicker({ locationId: KATHMANDU_CITY.id, label: "Kathmandu" });
    await waitFor(() => expect(screen.getByLabelText("Province")).toHaveValue(BAGMATI.id));

    await chooseProvince("Koshi");

    expect(onSelect).toHaveBeenCalledWith(null);
    await waitFor(() => expect(screen.getByLabelText("City")).toHaveValue(""));
  });

  it("tells the shopper when provinces fail to load", async () => {
    vi.mocked(locationApi.listChildren).mockRejectedValue(new Error("offline"));
    renderPicker();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn't load provinces right now. Please try again",
    );
  });
});
