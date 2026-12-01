import type * as OutfiqeHooks from "@outfiqe/hooks";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { locationApi } from "../api/locationApi";
import type { LocationChild, LocationSelection, LocationView } from "../schemas/locationSchemas";
import { LocationPicker } from "./LocationPicker";

vi.mock("@outfiqe/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof OutfiqeHooks>()),
  useDebouncedValue: <Value,>(value: Value) => value,
}));

vi.mock("../api/locationApi", () => ({
  locationApi: { search: vi.fn(), listChildren: vi.fn(), get: vi.fn() },
}));

const GODAWARI_VIEW: LocationView = {
  id: "location-godawari",
  level: "MUNICIPALITY",
  name: "Godawari Municipality",
  shortName: "Godawari",
  nameNe: null,
  label: "Godawari, Lalitpur",
  path: [],
};

const BAGMATI: LocationChild = {
  id: "location-bagmati",
  level: "PROVINCE",
  name: "Bagmati Province",
  shortName: "Bagmati",
  nameNe: null,
  hasChildren: true,
};

const LALITPUR_DISTRICT: LocationChild = {
  id: "location-lalitpur-district",
  level: "DISTRICT",
  name: "Lalitpur",
  shortName: "Lalitpur",
  nameNe: null,
  hasChildren: true,
};

const GODAWARI_MUNICIPALITY: LocationChild = {
  id: GODAWARI_VIEW.id,
  level: "MUNICIPALITY",
  name: "Godawari",
  shortName: "Godawari",
  nameNe: null,
  hasChildren: true,
};

const JHAMSIKHEL_AREA: LocationChild = {
  id: "location-jhamsikhel",
  level: "AREA",
  name: "Jhamsikhel",
  shortName: "Jhamsikhel",
  nameNe: null,
  hasChildren: false,
};

const CHILDREN_BY_PARENT_ID = new Map<string | null, LocationChild[]>([
  [null, [BAGMATI]],
  [BAGMATI.id, [LALITPUR_DISTRICT]],
  [LALITPUR_DISTRICT.id, [GODAWARI_MUNICIPALITY]],
  [GODAWARI_MUNICIPALITY.id, [JHAMSIKHEL_AREA]],
]);

const PickerHarness = ({
  onSelect,
  initialSelection,
}: {
  onSelect: (selection: LocationSelection) => void;
  initialSelection: LocationSelection | null;
}) => {
  const [selection, setSelection] = useState<LocationSelection | null>(initialSelection);
  return (
    <LocationPicker
      aria-label="Place"
      value={selection}
      onChange={(nextSelection) => {
        setSelection(nextSelection);
        onSelect(nextSelection);
      }}
    />
  );
};

const renderPicker = (initialSelection: LocationSelection | null = null) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onSelect = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <PickerHarness onSelect={onSelect} initialSelection={initialSelection} />
    </QueryClientProvider>,
  );
  return onSelect;
};

const typePlace = (typed: string) => {
  const input = screen.getByLabelText("Place");
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: typed } });
  return input;
};

const openBrowser = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole("button", { name: "Browse by province" }));
  return screen.findByRole("dialog");
};

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

beforeEach(() => {
  vi.mocked(locationApi.search).mockReset();
  vi.mocked(locationApi.listChildren).mockReset();
  vi.mocked(locationApi.get).mockReset();
  vi.mocked(locationApi.listChildren).mockImplementation(
    async (parentId) => CHILDREN_BY_PARENT_ID.get(parentId) ?? [],
  );
  vi.mocked(locationApi.get).mockResolvedValue(GODAWARI_VIEW);
});

describe("LocationPicker search", () => {
  it("lists matching places by their label and selects the clicked one", async () => {
    vi.mocked(locationApi.search).mockResolvedValue([GODAWARI_VIEW]);
    const onSelect = renderPicker();

    typePlace("God");
    fireEvent.click(await screen.findByRole("option", { name: "Godawari, Lalitpur" }));

    expect(onSelect).toHaveBeenCalledWith({
      locationId: "location-godawari",
      label: "Godawari, Lalitpur",
    });
    expect(screen.getByLabelText("Place")).toHaveValue("Godawari, Lalitpur");
  });

  it("asks for at least two letters without searching", () => {
    renderPicker();

    typePlace("G");

    expect(screen.getByText("Type at least 2 letters, or browse by province.")).toBeInTheDocument();
    expect(locationApi.search).not.toHaveBeenCalled();
  });

  it("says when no place matches", async () => {
    vi.mocked(locationApi.search).mockResolvedValue([]);
    renderPicker();

    typePlace("Nowhereville");

    expect(await screen.findByText(/No matching place/)).toBeInTheDocument();
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
  });

  it("shows an error line when the search fails", async () => {
    vi.mocked(locationApi.search).mockRejectedValue(new Error("offline"));
    renderPicker();

    typePlace("God");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn't load places right now. Please try again",
    );
  });

  it("does not choose unmatched text when the visitor presses Enter", async () => {
    vi.mocked(locationApi.search).mockResolvedValue([]);
    const onSelect = renderPicker();

    const input = typePlace("Nowhereville");
    await screen.findByText(/No matching place/);
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(onSelect).not.toHaveBeenCalled();
  });

  it("puts the last chosen place back when the visitor leaves without choosing", () => {
    renderPicker({ locationId: "location-godawari", label: "Godawari, Lalitpur" });

    const input = typePlace("Nowhereville");
    fireEvent.blur(input);

    expect(input).toHaveValue("Godawari, Lalitpur");
  });
});

describe("LocationPicker browse", () => {
  it("drills from province to district to municipality and selects it", async () => {
    const user = userEvent.setup();
    const onSelect = renderPicker();

    const dialog = await openBrowser(user);
    await user.click(await within(dialog).findByRole("button", { name: /Bagmati Province/ }));
    await user.click(await within(dialog).findByRole("button", { name: /Lalitpur/ }));
    await user.click(await within(dialog).findByRole("button", { name: "Godawari" }));

    expect(locationApi.get).toHaveBeenCalledWith("location-godawari");
    await vi.waitFor(() =>
      expect(onSelect).toHaveBeenCalledWith({
        locationId: "location-godawari",
        label: "Godawari, Lalitpur",
      }),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("lets a municipality with areas be drilled into and an area chosen", async () => {
    vi.mocked(locationApi.get).mockResolvedValue({
      ...GODAWARI_VIEW,
      id: JHAMSIKHEL_AREA.id,
      level: "AREA",
      label: "Jhamsikhel, Lalitpur",
    });
    const user = userEvent.setup();
    const onSelect = renderPicker();

    const dialog = await openBrowser(user);
    await user.click(await within(dialog).findByRole("button", { name: /Bagmati Province/ }));
    await user.click(await within(dialog).findByRole("button", { name: /Lalitpur/ }));
    await user.click(await within(dialog).findByRole("button", { name: "Areas in Godawari" }));
    await user.click(await within(dialog).findByRole("button", { name: "Jhamsikhel" }));

    await vi.waitFor(() =>
      expect(onSelect).toHaveBeenCalledWith({
        locationId: "location-jhamsikhel",
        label: "Jhamsikhel, Lalitpur",
      }),
    );
  });

  it("goes back one step and jumps to the top through the breadcrumb", async () => {
    const user = userEvent.setup();
    renderPicker();

    const dialog = await openBrowser(user);
    await user.click(await within(dialog).findByRole("button", { name: /Bagmati Province/ }));
    expect(await within(dialog).findByRole("button", { name: /Lalitpur/ })).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Back" }));
    expect(
      await within(dialog).findByRole("button", { name: /Bagmati Province/ }),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: /Bagmati Province/ }));
    await user.click(await within(dialog).findByRole("button", { name: "All provinces" }));
    expect(
      await within(dialog).findByRole("button", { name: /Bagmati Province/ }),
    ).toBeInTheDocument();
  });

  it("says when a list is empty", async () => {
    vi.mocked(locationApi.listChildren).mockResolvedValue([]);
    const user = userEvent.setup();
    renderPicker();

    await openBrowser(user);

    expect(await screen.findByText("Nothing is listed here yet.")).toBeInTheDocument();
  });

  it("shows an error with a retry when a list fails to load", async () => {
    vi.mocked(locationApi.listChildren).mockRejectedValueOnce(new Error("offline"));
    const user = userEvent.setup();
    renderPicker();

    await openBrowser(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn't load this list. Please try again",
    );

    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: /Bagmati Province/ })).toBeInTheDocument();
  });

  it("tells the visitor when the chosen place can't be fetched", async () => {
    vi.mocked(locationApi.get).mockRejectedValue(new Error("offline"));
    const user = userEvent.setup();
    const onSelect = renderPicker();

    const dialog = await openBrowser(user);
    await user.click(await within(dialog).findByRole("button", { name: /Bagmati Province/ }));
    await user.click(await within(dialog).findByRole("button", { name: /Lalitpur/ }));
    await user.click(await within(dialog).findByRole("button", { name: "Godawari" }));

    expect(await within(dialog).findByText(/couldn't select that place/)).toBeInTheDocument();
    expect(onSelect).not.toHaveBeenCalled();
  });
});
