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
  stubManagedLocationSearch,
} from "@test/locationApiMock";
import { render, screen } from "@testing-library/react";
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
  isDeliveryEnabled: false,
  isDeliverable: false,
});
const PATAN = locationChild({
  id: "municipality-patan",
  level: "MUNICIPALITY",
  shortName: "Patan",
  name: "Patan Municipality",
});

const GODAWARI_MATCH = locationView({
  path: [
    { id: BAGMATI.id, level: "PROVINCE", shortName: "Bagmati" },
    { id: LALITPUR.id, level: "DISTRICT", shortName: "Lalitpur" },
  ],
});

const TREE = {
  [ROOT_PARENT_KEY]: [BAGMATI],
  [BAGMATI.id]: [LALITPUR],
  [LALITPUR.id]: [GODAWARI, PATAN],
};

const SEARCH_BOX_NAME = "Search a city or area";

const wrapper = ({ children }: { children: ReactNode }) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
};

const renderPage = () => render(<LocationsPage />, { wrapper });

describe("LocationsPage search", () => {
  it("asks for at least two letters before searching", async () => {
    stubManagedLocationChildren(() => TREE);
    const user = userEvent.setup();
    renderPage();

    await user.type(await screen.findByRole("textbox", { name: SEARCH_BOX_NAME }), "g");

    expect(await screen.findByText("Type at least 2 letters to search.")).toBeInTheDocument();
  });

  it("lists matches with the level and where they sit", async () => {
    stubManagedLocationChildren(() => TREE);
    stubManagedLocationSearch(() => [GODAWARI_MATCH]);
    const user = userEvent.setup();
    renderPage();

    await user.type(await screen.findByRole("textbox", { name: SEARCH_BOX_NAME }), "god");

    const match = await screen.findByRole("button", { name: /Godawari, Lalitpur/ });
    expect(match).toHaveTextContent("Municipality in Lalitpur, Bagmati");
  });

  it("opens the place's district, highlights its row and moves focus to it", async () => {
    stubManagedLocationChildren(() => TREE);
    stubManagedLocationSearch(() => [GODAWARI_MATCH]);
    const user = userEvent.setup();
    renderPage();

    await user.type(await screen.findByRole("textbox", { name: SEARCH_BOX_NAME }), "god");
    await user.click(await screen.findByRole("button", { name: /Godawari, Lalitpur/ }));

    const switchOffRow = (
      await screen.findByRole("switch", { name: "Delivery in Godawari" })
    ).closest("li");
    expect(switchOffRow).toHaveAttribute("data-highlighted", "true");
    expect(switchOffRow).toHaveFocus();
    expect(screen.getByText("Patan").closest("li")).not.toHaveAttribute("data-highlighted");
    const breadcrumb = screen.getByRole("navigation", { name: "Where you are in the list" });
    expect(breadcrumb).toHaveTextContent("All provinces");
    expect(breadcrumb).toHaveTextContent("Bagmati");
    expect(screen.getByText("Lalitpur", { selector: "[aria-current=page]" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Matching places" })).not.toBeInTheDocument();
  });

  it("searches the whole country from the top and one province once inside it", async () => {
    stubManagedLocationChildren(() => TREE);
    const requestedProvinceIds: (string | null)[] = [];
    stubManagedLocationSearch((searchParams) => {
      requestedProvinceIds.push(searchParams.get("provinceId"));
      return [GODAWARI_MATCH];
    });
    const user = userEvent.setup();
    renderPage();

    const searchBox = await screen.findByRole("textbox", { name: SEARCH_BOX_NAME });
    await user.type(searchBox, "god");
    await screen.findByRole("button", { name: /Godawari, Lalitpur/ });
    await user.clear(searchBox);
    await user.click(await screen.findByRole("button", { name: "Open Bagmati" }));
    await user.type(searchBox, "god");
    await screen.findByRole("button", { name: /Godawari, Lalitpur/ });

    expect(requestedProvinceIds).toEqual([null, BAGMATI.id]);
  });

  it("says so when no place matches", async () => {
    stubManagedLocationChildren(() => TREE);
    stubManagedLocationSearch(() => []);
    const user = userEvent.setup();
    renderPage();

    await user.type(await screen.findByRole("textbox", { name: SEARCH_BOX_NAME }), "zzz");

    expect(await screen.findByText(/No place matches/)).toBeInTheDocument();
  });

  it("offers a retry when the search fails and recovers", async () => {
    stubManagedLocationChildren(() => TREE);
    let shouldFail = true;
    mswServer.use(
      http.get(`${LOCATION_API_BASE}/locations/manage/search`, () =>
        shouldFail
          ? failureEnvelope("Server error", 500)
          : okEnvelope({ locations: [GODAWARI_MATCH] }),
      ),
    );
    const user = userEvent.setup();
    renderPage();

    await user.type(await screen.findByRole("textbox", { name: SEARCH_BOX_NAME }), "god");
    expect(await screen.findByText("Couldn't search places right now.")).toBeInTheDocument();
    shouldFail = false;
    await user.click(screen.getByRole("button", { name: "Retry search" }));

    expect(await screen.findByRole("button", { name: /Godawari, Lalitpur/ })).toBeInTheDocument();
  });

  it("clears the search and returns to browsing on Escape", async () => {
    stubManagedLocationChildren(() => TREE);
    stubManagedLocationSearch(() => [GODAWARI_MATCH]);
    const user = userEvent.setup();
    renderPage();

    const searchBox = await screen.findByRole("textbox", { name: SEARCH_BOX_NAME });
    await user.type(searchBox, "god");
    await screen.findByRole("button", { name: /Godawari, Lalitpur/ });
    await user.keyboard("{Escape}");

    expect(searchBox).toHaveValue("");
    expect(screen.queryByRole("list", { name: "Matching places" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open Bagmati" })).toBeInTheDocument();
  });
});
