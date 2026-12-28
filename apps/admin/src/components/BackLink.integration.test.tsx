import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { useRecordSearch } from "@/lib/useRecordSearch";

import { BackLink } from "./BackLink";
import { brandPlatformComponents } from "./brandPlatformComponents";

const { LinkComponent } = brandPlatformComponents;

const OrderListProbe = () => {
  const { searchText, setSearchText } = useRecordSearch();
  return (
    <>
      <input
        aria-label="Search"
        value={searchText}
        onChange={(event) => setSearchText(event.target.value)}
      />
      <LinkComponent href="/orders/o-1">Order o-1</LinkComponent>
    </>
  );
};

const renderOrderPages = (initialEntry: string) => {
  const rootRoute = createRootRoute({ component: Outlet });
  const listRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/orders",
    component: OrderListProbe,
  });
  const detailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/orders/$orderId",
    component: () => <BackLink to="/orders">All orders</BackLink>,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([listRoute, detailRoute]),
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  });
  render(<RouterProvider router={router} />);
  return router;
};

describe("BackLink", () => {
  it("returns to the list with its search and filters still applied", async () => {
    const user = userEvent.setup();
    const router = renderOrderPages("/orders?status=PLACED");

    await user.type(await screen.findByRole("textbox", { name: "Search" }), "asha");
    await waitFor(() =>
      expect(router.state.location.state).toMatchObject({ recordSearch: "asha" }),
    );
    await user.click(screen.getByRole("link", { name: "Order o-1" }));
    await user.click(await screen.findByRole("link", { name: "All orders" }));

    expect(await screen.findByRole("textbox", { name: "Search" })).toHaveValue("asha");
    expect(router.state.location.search).toEqual({ status: "PLACED" });
  });

  it("opens the plain list when the record was opened some other way", async () => {
    const user = userEvent.setup();
    const router = renderOrderPages("/orders/o-1");

    await user.click(await screen.findByRole("link", { name: "All orders" }));

    expect(await screen.findByRole("textbox", { name: "Search" })).toHaveValue("");
    expect(router.state.location.pathname).toBe("/orders");
  });
});
