import { createApiClient, createSizeStandardsApi, type SizeStandard } from "@outfiqe/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { BrandSizeStandardCard } from "./BrandSizeStandardCard";
import { BrandSizeStandardEditor } from "./BrandSizeStandardEditor";
import { BrandSizeStandardFormModal } from "./BrandSizeStandardFormModal";

const SAVED_STANDARD: SizeStandard = {
  id: "standard-1",
  name: "Letter",
  labels: [
    { id: "label-s", label: "S" },
    { id: "label-m", label: "M" },
  ],
};

const describeSaveError = (error: unknown) => (error instanceof Error ? error.message : "Failed");

const buildSizeStandardsApi = () => ({
  ...createSizeStandardsApi(createApiClient({ baseURL: "/api" })),
  create: vi.fn().mockResolvedValue(SAVED_STANDARD),
  update: vi.fn().mockResolvedValue(SAVED_STANDARD),
});

const renderWithQueryClient = (ui: ReactNode) =>
  render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

const renderEditor = (sizeStandard?: SizeStandard) => {
  const sizeStandardsApi = buildSizeStandardsApi();
  const onSaved = vi.fn();
  const onCancel = vi.fn();
  renderWithQueryClient(
    <BrandSizeStandardEditor
      sizeStandard={sizeStandard}
      sizeStandardsApi={sizeStandardsApi}
      describeSaveError={describeSaveError}
      onSaved={onSaved}
      onCancel={onCancel}
    />,
  );
  return { sizeStandardsApi, onSaved, onCancel };
};

const labelsInOrder = () =>
  within(screen.getByRole("list"))
    .getAllByRole("listitem")
    .map((listItem) => listItem.querySelector("span")?.textContent);

const saveEditor = () =>
  userEvent.click(screen.getByRole("button", { name: "Save size standard" }));

describe("BrandSizeStandardEditor", () => {
  it("starts from a template and keeps a name the brand typed", async () => {
    renderEditor();

    await userEvent.type(screen.getByLabelText("Name"), "Kurtas");
    await userEvent.click(screen.getByRole("button", { name: "Letter sizes" }));

    expect(labelsInOrder()).toEqual(["XS", "S", "M", "L", "XL", "XXL"]);
    expect(screen.getByLabelText("Name")).toHaveValue("Kurtas");
  });

  it("names an unnamed standard after its template", async () => {
    renderEditor();

    await userEvent.click(screen.getByRole("button", { name: "Waist sizes" }));

    expect(screen.getByLabelText("Name")).toHaveValue("Waist sizes");
  });

  it("adds sizes with Enter, refuses a duplicate, and reorders and removes them", async () => {
    renderEditor();
    const newSizeInput = screen.getByLabelText("New size");

    await userEvent.type(newSizeInput, "S{Enter}");
    await userEvent.type(newSizeInput, "M{Enter}");
    await userEvent.type(newSizeInput, "m{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent("m is already in this size standard");

    await userEvent.click(screen.getByRole("button", { name: "Move M earlier" }));
    expect(labelsInOrder()).toEqual(["M", "S"]);

    await userEvent.click(screen.getByRole("button", { name: "Move M later" }));
    expect(labelsInOrder()).toEqual(["S", "M"]);

    await userEvent.click(screen.getByRole("button", { name: "Remove M" }));
    expect(labelsInOrder()).toEqual(["S"]);
  });

  it("creates the standard and hands it back", async () => {
    const { sizeStandardsApi, onSaved } = renderEditor();

    await userEvent.type(screen.getByLabelText("Name"), "Waist");
    await userEvent.type(screen.getByLabelText("New size"), "30{Enter}");
    await saveEditor();

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(SAVED_STANDARD));
    expect(sizeStandardsApi.create).toHaveBeenCalledWith({ name: "Waist", labels: ["30"] });
  });

  it("explains what's missing instead of saving an empty standard", async () => {
    const { sizeStandardsApi } = renderEditor();

    await userEvent.type(screen.getByLabelText("Name"), "Empty");
    await saveEditor();

    expect(screen.getByRole("alert")).toHaveTextContent("Add at least one size");
    expect(sizeStandardsApi.create).not.toHaveBeenCalled();
  });

  it("refuses an empty size", async () => {
    renderEditor();

    await userEvent.click(screen.getByRole("button", { name: "Add size" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Type a size");
  });

  it("edits an existing standard without offering templates", async () => {
    const { sizeStandardsApi, onSaved } = renderEditor(SAVED_STANDARD);

    expect(screen.queryByRole("button", { name: "Letter sizes" })).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("New size"), "L{Enter}");
    await saveEditor();

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(sizeStandardsApi.update).toHaveBeenCalledWith("standard-1", {
      name: "Letter",
      labels: ["S", "M", "L"],
    });
  });

  it("stays open and says why when saving fails", async () => {
    const { sizeStandardsApi, onSaved } = renderEditor(SAVED_STANDARD);
    sizeStandardsApi.update.mockRejectedValue(new Error("That name is taken."));

    await saveEditor();

    expect(await screen.findByText("That name is taken.")).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe("BrandSizeStandardFormModal", () => {
  it("focuses the name, then hands back the saved standard and closes", async () => {
    const onSaved = vi.fn();
    const onClose = vi.fn();
    renderWithQueryClient(
      <BrandSizeStandardFormModal
        sizeStandard={SAVED_STANDARD}
        sizeStandardsApi={buildSizeStandardsApi()}
        describeSaveError={describeSaveError}
        onSaved={onSaved}
        onClose={onClose}
      />,
    );

    expect(screen.getByRole("dialog", { name: "Edit size standard" })).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveFocus();
    await saveEditor();

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onSaved).toHaveBeenCalledWith(SAVED_STANDARD);
  });
});

describe("BrandSizeStandardCard", () => {
  const renderCard = (overrides: Partial<ComponentProps<typeof BrandSizeStandardCard>> = {}) => {
    const onEdit = vi.fn();
    const onArchive = vi.fn();
    render(
      <BrandSizeStandardCard
        sizeStandard={SAVED_STANDARD}
        isArchiving={false}
        onEdit={onEdit}
        onArchive={onArchive}
        {...overrides}
      />,
    );
    return { onEdit, onArchive };
  };

  it("shows the sizes in order with edit and archive", async () => {
    const { onEdit, onArchive } = renderCard();

    expect(screen.getByRole("heading", { name: "Letter" })).toBeInTheDocument();
    expect(screen.getByText("S · M")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Edit Letter" }));
    await userEvent.click(screen.getByRole("button", { name: "Archive Letter" }));

    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onArchive).toHaveBeenCalledTimes(1);
  });

  it("says why archiving failed and blocks archiving twice", () => {
    renderCard({ isArchiving: true, archiveErrorMessage: "Couldn't archive it." });

    expect(screen.getByText("Couldn't archive it.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Archive Letter" })).toBeDisabled();
  });
});
