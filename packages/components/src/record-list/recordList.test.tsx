import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { platformComponents } from "../testing/brandDashboardFixtures";
import {
  RecordFilterChips,
  RecordList,
  RecordRow,
  RecordToolbar,
  WITHDRAW_REQUEST_STATUS_DESCRIPTION,
} from "./index";

const ORDER_NOUN = { singular: "order", plural: "orders" };

type OrderListOverrides = Partial<
  Omit<Parameters<typeof RecordList>[0], "renderRecord" | "renderRecords">
>;

const renderOrderList = (overrides: OrderListOverrides = {}) => {
  const onRetry = vi.fn();
  const onLoadMore = vi.fn();
  render(
    <RecordList
      label="Orders"
      noun={ORDER_NOUN}
      records={[{ id: "o-1" }, { id: "o-2" }]}
      renderRecord={({ id }) => <span>{id}</span>}
      emptyMessage="No orders yet."
      isLoading={false}
      onRetry={onRetry}
      onLoadMore={onLoadMore}
      {...overrides}
    />,
  );
  return { onRetry, onLoadMore };
};

describe("RecordList", () => {
  it("announces loading without claiming the list is empty", () => {
    renderOrderList({ isLoading: true, records: [], hasMedia: true });

    expect(screen.getByRole("status", { name: "Loading orders" })).toBeInTheDocument();
    expect(screen.queryByText("No orders yet.")).not.toBeInTheDocument();
  });

  it("offers a retry when loading fails", () => {
    const { onRetry } = renderOrderList({ records: [], errorMessage: "Couldn't load orders." });

    expect(screen.getByText("Couldn't load orders.")).toBeInTheDocument();
    expect(screen.queryByText("No orders yet.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("shows the empty message when there is nothing to list", () => {
    renderOrderList({ records: [] });

    expect(screen.getByText("No orders yet.")).toBeInTheDocument();
  });

  it("counts the records when all of them are loaded", () => {
    renderOrderList();

    expect(screen.getByText("2 orders")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
  });

  it("names a single record in the singular", () => {
    renderOrderList({ records: [{ id: "o-1" }] });

    expect(screen.getByText("1 order")).toBeInTheDocument();
  });

  it("says when more records can be loaded", () => {
    const { onLoadMore } = renderOrderList({ hasMore: true });

    expect(screen.getByText("Showing the first 2 orders")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(onLoadMore).toHaveBeenCalledOnce();
  });
});

describe("RecordList with a table", () => {
  it("lets the page draw the table and counts every record across pages", () => {
    render(
      <RecordList
        label="Contacts"
        noun={{ singular: "contact", plural: "contacts" }}
        records={[{ id: "c-1" }]}
        totalCount={40}
        renderRecords={(contacts) => <table aria-label="Contacts">{contacts.length}</table>}
        emptyMessage="No contacts yet."
        isLoading={false}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByRole("table", { name: "Contacts" })).toBeInTheDocument();
    expect(screen.getByText("40 contacts")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
});

describe("RecordRow", () => {
  it("links to the record and keeps its actions outside the link", () => {
    render(
      <RecordRow
        href="/orders/o-1"
        LinkComponent={platformComponents.LinkComponent}
        title="Linen shirt"
        details="Asha Rai"
        actions={<button type="button">Approve</button>}
        footer="Paid by bank"
      />,
    );

    const recordLink = screen.getByRole("link", { name: /Linen shirt/ });
    expect(recordLink).toHaveAttribute("href", "/orders/o-1");
    expect(recordLink).not.toContainElement(screen.getByRole("button", { name: "Approve" }));
    expect(screen.getByText("Paid by bank")).toBeInTheDocument();
  });

  it("opens a dialog through a named button", () => {
    const onOpen = vi.fn();
    render(<RecordRow title="Linen shirt" onOpen={onOpen} openLabel="View Linen shirt" />);

    fireEvent.click(screen.getByRole("button", { name: "View Linen shirt" }));
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it("is plain text when there is nothing to open", () => {
    render(<RecordRow title="Linen shirt" />);

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("RecordToolbar and RecordFilterChips", () => {
  it("marks the chosen filter, caps large counts and reports a new choice", () => {
    const chooseStatus = vi.fn();
    render(
      <RecordToolbar>
        <RecordFilterChips
          label="Filter by status"
          value="PENDING"
          onChange={chooseStatus}
          options={[
            {
              value: "PENDING",
              label: WITHDRAW_REQUEST_STATUS_DESCRIPTION.PENDING.label,
              count: 140,
            },
            { value: "PAID", label: "Paid", count: 3 },
            { value: "REJECTED", label: "Rejected", count: 0 },
          ]}
        />
      </RecordToolbar>,
    );

    expect(screen.getByRole("group", { name: "Filter by status" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pending (99+)" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Rejected" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Paid (3)" }));
    expect(chooseStatus).toHaveBeenCalledWith("PAID");
  });

  it("reports what is typed in the search box", () => {
    const changeSearch = vi.fn();
    render(
      <RecordToolbar
        search={{
          value: "",
          onValueChange: changeSearch,
          label: "Search orders",
          placeholder: "Order number",
        }}
      />,
    );

    fireEvent.change(screen.getByRole("textbox", { name: "Search orders" }), {
      target: { value: "asha" },
    });
    expect(changeSearch).toHaveBeenCalledWith("asha");
  });
});
