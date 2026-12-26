import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Sidebar, type SidebarProps } from "./Sidebar";
import { SidebarSkeleton } from "./SidebarSkeleton";

const SECTIONS: SidebarProps["sections"] = [
  { id: "main", items: [{ id: "products", href: "/products", label: "Products" }] },
];

const renderSidebar = (props: Partial<SidebarProps> = {}) =>
  render(
    <Sidebar
      sections={SECTIONS}
      navigation={{ pathname: "/", navigate: vi.fn() }}
      ariaLabel="Test sidebar"
      {...props}
    />,
  );

describe("Sidebar", () => {
  it("puts the header and the collapse toggle in one row with the toolbar below it", () => {
    renderSidebar({
      header: <p>Account</p>,
      toolbar: <input aria-label="Search" />,
      onToggleCollapse: vi.fn(),
    });

    const toggle = screen.getByRole("button", { name: "Collapse sidebar" });
    const topRow = screen.getByText("Account").parentElement;
    const toolbarCell = screen.getByLabelText("Search").parentElement;

    expect(topRow).toContainElement(toggle);
    expect(toolbarCell).not.toBe(topRow);
    expect(topRow?.nextElementSibling).toBe(toolbarCell);
  });

  it("hides the toolbar while collapsed", () => {
    renderSidebar({
      header: <p>Account</p>,
      toolbar: <input aria-label="Search" />,
      onToggleCollapse: vi.fn(),
      collapsed: true,
    });

    expect(screen.queryByLabelText("Search")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeInTheDocument();
  });

  it("calls the collapse handler when the toggle is pressed", () => {
    const onToggleCollapse = vi.fn();
    renderSidebar({ header: <p>Account</p>, onToggleCollapse });

    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));

    expect(onToggleCollapse).toHaveBeenCalledOnce();
  });

  it("renders no top card without a header, toolbar or toggle", () => {
    renderSidebar();

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Products" })).toBeInTheDocument();
  });

  it("sticks to the page by default", () => {
    renderSidebar();

    expect(screen.getByRole("navigation", { name: "Test sidebar" })).toHaveClass("sticky");
  });

  it("fills its container instead of sticking when asked to", () => {
    renderSidebar({ fillContainer: true });

    const navigation = screen.getByRole("navigation", { name: "Test sidebar" });
    expect(navigation).toHaveClass("h-full");
    expect(navigation).not.toHaveClass("sticky");
  });

  it("lets the loading skeleton fill its container too", () => {
    render(<SidebarSkeleton ariaLabel="Loading sidebar" fillContainer />);

    expect(screen.getByRole("navigation", { name: "Loading sidebar" })).toHaveClass("h-full");
  });
});
