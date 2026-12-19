import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ReportContentModal } from "./ReportContentModal";

const renderModal = (targetLabel: Parameters<typeof ReportContentModal>[0]["targetLabel"]) =>
  render(
    <ReportContentModal
      targetLabel={targetLabel}
      isPending={false}
      onConfirm={vi.fn()}
      onCancel={vi.fn()}
    />,
  );

describe("ReportContentModal", () => {
  it("offers 'Not fashion-related' when reporting a drop", () => {
    renderModal("drop");

    expect(screen.getByRole("radio", { name: "Not fashion-related" })).toBeInTheDocument();
  });

  it.each(["chime", "build", "photo", "product"] as const)(
    "does not offer 'Not fashion-related' when reporting a %s",
    (targetLabel) => {
      renderModal(targetLabel);

      expect(screen.queryByRole("radio", { name: "Not fashion-related" })).not.toBeInTheDocument();
    },
  );

  it("offers the counterfeit reason only for a product", () => {
    renderModal("product");

    expect(screen.getByRole("radio", { name: "Fake or counterfeit item" })).toBeInTheDocument();
  });
});
