import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { OrdersPage } from "./OrdersPage";

const ORDERS_URL = "http://localhost:3000/api/orders/admin";

const buildOrder = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: "order-1",
  createdAt: "2026-01-05T00:00:00.000Z",
  fullName: "Asha Rai",
  paymentMethod: "COD",
  paymentStatus: "PAID",
  fulfilmentStatus: "PLACED",
  subtotal: 2400,
  deliveryFee: 0,
  codFee: 0,
  total: 2400,
  refundedAmount: 0,
  buyerName: "Asha Rai",
  buyerEmail: "asha@example.com",
  needsManualRefund: false,
  itemCount: 1,
  firstItemImageUrl: null,
  firstItemProductName: "Wide-leg trousers",
  ...overrides,
});

const stubOrders = () => {
  const requestedStatuses: (string | null)[] = [];
  mswServer.use(
    http.get(ORDERS_URL, ({ request }) => {
      requestedStatuses.push(new URL(request.url).searchParams.get("status"));
      return HttpResponse.json({
        success: true,
        data: { orders: [buildOrder()], nextCursor: null },
      });
    }),
  );
  return requestedStatuses;
};

describe("OrdersPage", () => {
  it("says the orders could not load without also claiming there are none", async () => {
    mswServer.use(
      http.get(ORDERS_URL, () =>
        HttpResponse.json({ success: false, message: "Something went wrong." }, { status: 500 }),
      ),
    );
    renderWithRouter(<OrdersPage />, { path: "/orders" });

    expect(await screen.findByText("Couldn't load orders.")).toBeInTheDocument();
    expect(screen.queryByText("Nothing here right now.")).not.toBeInTheDocument();
  });

  it("shows the empty line when the list really is empty", async () => {
    mswServer.use(
      http.get(ORDERS_URL, () =>
        HttpResponse.json({ success: true, data: { orders: [], nextCursor: null } }),
      ),
    );
    renderWithRouter(<OrdersPage />, { path: "/orders" });

    expect(await screen.findByText("Nothing here right now.")).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load orders.")).not.toBeInTheDocument();
  });

  it("requests all orders and marks the All tab active with no status param", async () => {
    const requestedStatuses = stubOrders();
    renderWithRouter(<OrdersPage />, { path: "/orders" });

    expect(await screen.findByText("Asha Rai")).toBeInTheDocument();
    await waitFor(() => expect(requestedStatuses).toContain(null));
  });

  it("reads the status filter from the URL on load", async () => {
    const requestedStatuses = stubOrders();
    renderWithRouter(<OrdersPage />, { path: "/orders", initialEntry: "/orders?status=SHIPPED" });

    await screen.findByText("Asha Rai");
    await waitFor(() => expect(requestedStatuses).toContain("SHIPPED"));
  });

  it("puts the chosen status in the URL and refetches", async () => {
    const requestedStatuses = stubOrders();
    const user = userEvent.setup();
    const { router } = renderWithRouter(<OrdersPage />, { path: "/orders" });

    await user.click(await screen.findByRole("button", { name: "To pack" }));

    await waitFor(() => expect(router.state.location.search).toEqual({ status: "PLACED" }));
    await waitFor(() => expect(requestedStatuses).toContain("PLACED"));
  });

  it("clears the status param when All is picked again", async () => {
    stubOrders();
    const user = userEvent.setup();
    const { router } = renderWithRouter(<OrdersPage />, {
      path: "/orders",
      initialEntry: "/orders?status=PLACED",
    });

    await user.click(await screen.findByRole("button", { name: "All" }));

    await waitFor(() => expect(router.state.location.search).toEqual({}));
  });

  it("searches by what was typed once typing pauses, alongside the status filter", async () => {
    const requestedSearches: (string | null)[] = [];
    mswServer.use(
      http.get(ORDERS_URL, ({ request }) => {
        const { searchParams } = new URL(request.url);
        requestedSearches.push(`${searchParams.get("status")}|${searchParams.get("search")}`);
        return HttpResponse.json({
          success: true,
          data: { orders: [buildOrder()], nextCursor: null },
        });
      }),
    );
    const user = userEvent.setup();
    renderWithRouter(<OrdersPage />, { path: "/orders", initialEntry: "/orders?status=PLACED" });

    await user.type(await screen.findByRole("textbox", { name: "Search orders" }), " #28a55bf3 ");

    await waitFor(() => expect(requestedSearches).toContain("PLACED|#28a55bf3"));
    expect(requestedSearches.filter((entry) => entry?.includes("#28a55bf3"))).toHaveLength(1);
  });

  it("names the search in the empty state when nothing matches", async () => {
    mswServer.use(
      http.get(ORDERS_URL, ({ request }) =>
        HttpResponse.json({
          success: true,
          data: {
            orders: new URL(request.url).searchParams.has("search") ? [] : [buildOrder()],
            nextCursor: null,
          },
        }),
      ),
    );
    const user = userEvent.setup();
    renderWithRouter(<OrdersPage />, { path: "/orders" });

    await user.type(await screen.findByRole("textbox", { name: "Search orders" }), "#00000000");

    expect(await screen.findByText('No orders match "#00000000".')).toBeInTheDocument();
  });

  it("keeps the search in the URL so it is still there after opening an order", async () => {
    stubOrders();
    const user = userEvent.setup();
    const { router } = renderWithRouter(<OrdersPage />, {
      path: "/orders",
      initialEntry: "/orders?q=asha",
    });

    const searchBox = await screen.findByRole("textbox", { name: "Search orders" });
    expect(searchBox).toHaveValue("asha");

    await user.clear(searchBox);
    await user.type(searchBox, "bina");
    await waitFor(() => expect(router.state.location.search).toEqual({ q: "bina" }));
  });

  it("links each order to its detail page", async () => {
    stubOrders();
    renderWithRouter(<OrdersPage />, { path: "/orders" });

    expect(await screen.findByRole("link", { name: /Asha Rai/ })).toHaveAttribute(
      "href",
      `/orders/${buildOrder().id}`,
    );
  });
});
