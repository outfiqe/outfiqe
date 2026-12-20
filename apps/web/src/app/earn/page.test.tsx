import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import EarnPage, { metadata } from "./page";

vi.mock("@/components/SiteHeader", () => ({ SiteHeader: () => null }));
vi.mock("@/components/SiteFooter", () => ({ SiteFooter: () => null }));
vi.mock("@/components/MobileTabBar", () => ({ MobileTabBar: () => null }));
vi.mock("@/features/marketing/components/EarnActions", () => ({
  EarnActions: () => <a href="/register">Create your account</a>,
}));

describe("EarnPage", () => {
  it("has one page title and the section headings in order", () => {
    render(<EarnPage />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Your style has value.");
    const sectionHeadings = screen
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent);
    expect(sectionHeadings).toEqual([
      "How it works",
      "What muses get",
      "What we look for",
      "Common questions",
      "Ready when you are",
    ]);
  });

  it("answers the common questions and publishes them as FAQ structured data", () => {
    const { container } = render(<EarnPage />);

    expect(screen.getByText("Can I earn before I become a muse?")).toBeInTheDocument();
    const structuredData = [
      ...container.querySelectorAll('script[type="application/ld+json"]'),
    ].map((script) => JSON.parse(script.textContent ?? "{}"));
    expect(structuredData).toContainEqual(expect.objectContaining({ "@type": "FAQPage" }));
  });

  it("is indexable with a canonical URL", () => {
    expect(metadata.alternates?.canonical).toContain("/earn");
    expect(metadata.robots).not.toMatchObject({ index: false });
  });
});
