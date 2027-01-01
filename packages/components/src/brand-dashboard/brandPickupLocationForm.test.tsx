import type { PickupLocation } from "@outfiqe/client";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import {
  BrandPickupLocationFormModal,
  type PickupPlaceField,
} from "./BrandPickupLocationFormModal";

const SAVED_LOCATION: PickupLocation = {
  id: "location-1",
  label: "Studio",
  contactName: "Asha Rai",
  contactPhone: "9800000000",
  address: "Baseni, Ward 5",
  landmark: "Temple gate",
  locationId: "place-1",
  city: "Godawari, Lalitpur",
  countryCode: "NP",
  latitude: 27.6766,
  longitude: 85.3132,
  openingNote: null,
  isDefault: true,
  isCoveredByOutfiqePickup: true,
};

const renderPlacePicker = ({ value, onChange }: PickupPlaceField) => (
  <button
    type="button"
    onClick={() => onChange({ locationId: "place-2", label: "Patan, Lalitpur" })}
  >
    {value?.label ?? "Choose a place"}
  </button>
);

const renderForm = (
  overrides: Partial<React.ComponentProps<typeof BrandPickupLocationFormModal>> = {},
) => {
  const onSave = vi.fn();
  const onClose = vi.fn();
  render(
    <BrandPickupLocationFormModal
      isSaving={false}
      errorMessage={null}
      renderPlacePicker={renderPlacePicker}
      onSave={onSave}
      onClose={onClose}
      {...overrides}
    />,
  );
  return { onSave, onClose };
};

describe("BrandPickupLocationFormModal", () => {
  it("says what is missing instead of saving an empty form", async () => {
    const { onSave } = renderForm();

    await userEvent.click(screen.getByRole("button", { name: "Save location" }));

    expect(await screen.findByText("Give this location a name, like Studio")).toBeInTheDocument();
    expect(screen.getByText("Choose where the pickup is")).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("saves the typed details, the chosen place and the map pin", async () => {
    const { onSave } = renderForm();

    await userEvent.type(screen.getByLabelText("Location name"), "Warehouse");
    await userEvent.type(screen.getByLabelText("Contact person"), "Asha Rai");
    await userEvent.type(screen.getByLabelText("Contact phone"), "9800000000");
    await userEvent.click(screen.getByRole("button", { name: "Choose a place" }));
    await userEvent.type(screen.getByLabelText("Address"), "Patan Dhoka");
    await userEvent.type(screen.getByLabelText("Map pin (optional)"), "27.6, 85.3");
    await userEvent.click(screen.getByRole("button", { name: "Save location" }));

    await vi.waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        label: "Warehouse",
        contactName: "Asha Rai",
        contactPhone: "9800000000",
        address: "Patan Dhoka",
        landmark: null,
        locationId: "place-2",
        latitude: 27.6,
        longitude: 85.3,
        openingNote: null,
      }),
    );
  });

  it("opens a saved location for editing", () => {
    renderForm({ pickupLocation: SAVED_LOCATION });

    expect(screen.getByRole("dialog", { name: "Edit pickup location" })).toBeInTheDocument();
    expect(screen.getByLabelText("Location name")).toHaveValue("Studio");
    expect(screen.getByLabelText("Map pin (optional)")).toHaveValue("27.6766, 85.3132");
    expect(screen.getByRole("button", { name: "Godawari, Lalitpur" })).toBeInTheDocument();
  });

  it("shows why saving failed and can be closed", async () => {
    const { onClose } = renderForm({ errorMessage: "That contact phone number isn't valid." });

    expect(screen.getByText("That contact phone number isn't valid.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
