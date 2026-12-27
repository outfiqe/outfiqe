import { renderWithRouter } from "@test/renderWithRouter";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useTanStackSidebarNavigation } from "./useTanStackSidebarNavigation";

const ActiveHrefs = ({ hrefs }: { hrefs: string[] }) => {
  const { isActive, pathname } = useTanStackSidebarNavigation();
  return <p>{hrefs.filter((href) => isActive?.(href, pathname)).join(" ") || "none"}</p>;
};

const SIDEBAR_HREFS = ["/brand", "/brand/products", "/brand/orders"];

const LinkAddress = ({ href }: { href: string }) => (
  <p>{useTanStackSidebarNavigation().toLinkHref?.(href)}</p>
);

describe("useTanStackSidebarNavigation", () => {
  it("puts the app's base path in link addresses so they open in a new tab", async () => {
    renderWithRouter(<LinkAddress href="/brand/returns" />, { path: "/brand", basepath: "/admin" });

    expect(await screen.findByText("/admin/brand/returns")).toBeInTheDocument();
  });

  it.each([
    ["/brand", "/brand"],
    ["/brand/products", "/brand/products"],
    ["/brand/orders/g-1", "/brand/orders"],
  ])("highlights only %s's own entry", async (path, activeHref) => {
    renderWithRouter(<ActiveHrefs hrefs={SIDEBAR_HREFS} />, { path });

    expect(await screen.findByText(activeHref)).toBeInTheDocument();
  });
});
