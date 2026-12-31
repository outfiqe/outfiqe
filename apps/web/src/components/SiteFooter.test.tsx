import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SiteFooter } from "./SiteFooter";

vi.mock("./FooterBusinessDetails", () => ({ FooterBusinessDetails: () => null }));
import { FOOTER_AI_ASSISTANT_LINKS, FOOTER_LINK_GROUPS } from "./siteFooter.constants";

describe("SiteFooter", () => {
  it("renders the creator-commission disclosure", () => {
    render(<SiteFooter />);

    expect(
      screen.getByText(/muses may earn a commission when you shop the pieces they've tagged/i),
    ).toBeInTheDocument();
  });

  it("hangs one tag per link group, holding every link", () => {
    render(<SiteFooter />);

    for (const { title, links } of FOOTER_LINK_GROUPS) {
      const tag = screen.getByRole("navigation", { name: title });
      expect(within(tag).getByRole("heading", { name: title })).toBeInTheDocument();
      expect(
        within(tag)
          .getAllByRole("link")
          .map((link) => [link.textContent, link.getAttribute("href")]),
      ).toEqual(links.map(({ label, href }) => [label, href]));
    }
  });

  it("shows each link once, so phones and computers share the same tags", () => {
    render(<SiteFooter />);

    for (const { label } of FOOTER_LINK_GROUPS.flatMap(({ links }) => links)) {
      expect(screen.getAllByRole("link", { name: label })).toHaveLength(1);
    }
  });

  it.each([
    ["ChatGPT", "chatgpt.com"],
    ["Claude", "claude.ai"],
    ["Perplexity", "www.perplexity.ai"],
  ])("opens %s in a new tab with a question about Outfiqe ready", (assistantName, host) => {
    render(<SiteFooter />);

    const assistants = screen.getByRole("list", { name: "New here? Ask AI what Outfiqe is" });
    expect(within(assistants).getAllByRole("link")).toHaveLength(FOOTER_AI_ASSISTANT_LINKS.length);

    const link = within(assistants).getByRole("link", { name: new RegExp(assistantName) });
    expect(link).toHaveAttribute("target", "_blank");
    const { hostname, searchParams } = new URL(link.getAttribute("href") ?? "");
    expect(hostname).toBe(host);
    expect(searchParams.get("q")).toContain("What is Outfiqe (https://outfiqe.com)?");
  });

  it("prints the copyright line on the care label", () => {
    render(<SiteFooter />);

    expect(screen.getByText("Care label")).toBeInTheDocument();
    expect(screen.getByText(/All rights reserved/)).toBeInTheDocument();
  });

  it("has no language switch", () => {
    render(<SiteFooter />);

    expect(screen.queryByRole("group", { name: "Language / भाषा" })).not.toBeInTheDocument();
  });
});
