import { renderWithRouter } from "@test/renderWithRouter";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useTanStackSidebarNavigation } from "./useTanStackSidebarNavigation";

const ActiveHrefs = ({ hrefs }: { hrefs: string[] }) => {
  const { isActive, pathname } = useTanStackSidebarNavigation();
  return <p>{hrefs.filter((href) => isActive?.(href, pathname)).join(" ") || "none"}</p>;
};

const SIDEBAR_HREFS = ["/brand", "/brand/products", "/brand/orders"];

describe("useTanStackSidebarNavigation", () => {
  it.each([
    ["/brand", "/brand"],
    ["/brand/products", "/brand/products"],
    ["/brand/orders/g-1", "/brand/orders"],
  ])("highlights only %s's own entry", async (path, activeHref) => {
    renderWithRouter(<ActiveHrefs hrefs={SIDEBAR_HREFS} />, { path });

    expect(await screen.findByText(activeHref)).toBeInTheDocument();
  });
});
