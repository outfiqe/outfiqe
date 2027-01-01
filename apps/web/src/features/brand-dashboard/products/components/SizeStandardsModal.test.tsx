import type { SizeStandard } from "@outfiqe/client";
import { createQueryClientWrapper } from "@test/integration/queryClientWrapper";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SizeStandardsModal } from "./SizeStandardsModal";

const { archiveSizeStandard, updateSizeStandard } = vi.hoisted(() => ({
  archiveSizeStandard: vi.fn(),
  updateSizeStandard: vi.fn(),
}));
const refetch = vi.fn();

type StandardsQuery = {
  data: SizeStandard[] | undefined;
  isPending: boolean;
  isError: boolean;
  error: Error | null;
  refetch: typeof refetch;
};

let standardsQuery: StandardsQuery;

vi.mock("../hooks/useSizeStandards", () => ({
  useSizeStandards: () => standardsQuery,
}));

vi.mock("../api/sizeStandardsApi", () => ({
  sizeStandardsApi: { archive: archiveSizeStandard, update: updateSizeStandard },
}));

const renderModal = () =>
  render(<SizeStandardsModal open onClose={vi.fn()} />, { wrapper: createQueryClientWrapper() });

const letterStandard: SizeStandard = {
  id: "standard-1",
  name: "Letter sizes",
  labels: [
    { id: "label-s", label: "S" },
    { id: "label-m", label: "M" },
  ],
};

beforeEach(() => {
  archiveSizeStandard.mockReset().mockResolvedValue(undefined);
  refetch.mockReset();
  standardsQuery = {
    data: [letterStandard],
    isPending: false,
    isError: false,
    error: null,
    refetch,
  };
});

describe("SizeStandardsModal", () => {
  it("lists each standard with its sizes", () => {
    renderModal();

    expect(screen.getByText("Letter sizes")).toBeInTheDocument();
    expect(screen.getByText("S · M")).toBeInTheDocument();
  });

  it("archives a standard", async () => {
    renderModal();

    await userEvent.click(screen.getByRole("button", { name: "Archive Letter sizes" }));

    await waitFor(() => expect(archiveSizeStandard).toHaveBeenCalledWith("standard-1"));
  });

  it("opens the editor for a standard and for a new one", async () => {
    renderModal();

    await userEvent.click(screen.getByRole("button", { name: "Edit Letter sizes" }));
    expect(screen.getByLabelText("Name")).toHaveValue("Letter sizes");

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(screen.getByRole("button", { name: "New size standard" }));
    expect(screen.getByLabelText("Name")).toHaveValue("");
  });

  it("goes back to the list once an edited standard is saved", async () => {
    updateSizeStandard.mockResolvedValue(letterStandard);
    renderModal();

    await userEvent.click(screen.getByRole("button", { name: "Edit Letter sizes" }));
    await userEvent.click(screen.getByRole("button", { name: "Save size standard" }));

    expect(await screen.findByRole("button", { name: "Edit Letter sizes" })).toBeInTheDocument();
    expect(updateSizeStandard).toHaveBeenCalledWith("standard-1", {
      name: "Letter sizes",
      labels: ["S", "M"],
    });
  });

  it("explains that there are no standards yet", () => {
    standardsQuery = { ...standardsQuery, data: [] };
    renderModal();

    expect(
      screen.getByText("No size standards yet. Create one to start adding products."),
    ).toBeInTheDocument();
  });

  it("offers a retry when the standards can't load", async () => {
    standardsQuery = {
      ...standardsQuery,
      data: undefined,
      isError: true,
      error: new Error("Network down"),
    };
    renderModal();

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refetch).toHaveBeenCalled();
  });
});
