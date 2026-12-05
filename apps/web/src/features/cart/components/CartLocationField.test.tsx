import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Address } from "@/features/addresses";
import type { DeliveryQuote } from "@/features/delivery-zones";
import type { LocationSelection } from "@/features/locations";

import { CartLocationField } from "./CartLocationField";

const buildAddress = (overrides: Partial<Address>): Address => ({
  id: "address-1",
  label: "Home",
  fullName: "Sita Rai",
  phone: "9800000000",
  address: "Baluwatar",
  locationId: "location-kathmandu",
  city: "Kathmandu",
  landmark: null,
  isDefault: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  ...overrides,
});

const VALLEY_QUOTE: DeliveryQuote = {
  zoneId: "zone-valley",
  zoneName: "Kathmandu Valley",
  deliveryFee: 100,
  codHandlingFee: 50,
  freeDeliveryThreshold: 5000,
  estimatedDelivery: null,
};

const mocks = vi.hoisted(() => ({
  saveCartLocation: vi.fn(),
  requestedQuote: vi.fn(),
  savedAddresses: undefined as Address[] | undefined,
  deliveryQuote: undefined as DeliveryQuote | undefined,
}));

vi.mock("@/features/addresses", () => ({ useAddresses: () => ({ data: mocks.savedAddresses }) }));

vi.mock("@/features/delivery-zones", () => ({
  useDeliveryQuote: (locationId: string | null, subtotal: number) => {
    mocks.requestedQuote(locationId, subtotal);
    return { data: locationId === null ? undefined : mocks.deliveryQuote };
  },
}));

vi.mock("@/features/locations", () => ({
  LocationPicker: ({
    value,
    onChange,
  }: {
    value: LocationSelection | null;
    onChange: (selection: LocationSelection) => void;
  }) => (
    <input
      aria-label="Place"
      value={value?.label ?? ""}
      onChange={(event) => onChange({ locationId: "location-pokhara", label: event.target.value })}
    />
  ),
}));

vi.mock("../hooks/useUpdateCartLocation", () => ({
  useUpdateCartLocation: () => ({ mutate: mocks.saveCartLocation, isPending: false }),
}));

const emptyBag = { locationId: null, city: null, subtotal: 3000 };
const bagForKathmandu = {
  locationId: "location-kathmandu",
  city: "Kathmandu",
  subtotal: 3000,
};

beforeEach(() => {
  mocks.saveCartLocation.mockClear();
  mocks.requestedQuote.mockClear();
  mocks.savedAddresses = undefined;
  mocks.deliveryQuote = VALLEY_QUOTE;
});

describe("CartLocationField", () => {
  it("fills the bag place from the default saved address when the bag has none", () => {
    mocks.savedAddresses = [buildAddress({})];
    render(<CartLocationField cart={emptyBag} />);

    expect(mocks.saveCartLocation).toHaveBeenCalledExactlyOnceWith("location-kathmandu");
  });

  it("leaves a place the shopper already chose alone", () => {
    mocks.savedAddresses = [buildAddress({})];
    render(<CartLocationField cart={bagForKathmandu} />);

    expect(mocks.saveCartLocation).not.toHaveBeenCalled();
  });

  it("does not fill from an address saved without a place", () => {
    mocks.savedAddresses = [buildAddress({ locationId: null })];
    render(<CartLocationField cart={emptyBag} />);

    expect(mocks.saveCartLocation).not.toHaveBeenCalled();
  });

  it("does not fill from an address that is not the default", () => {
    mocks.savedAddresses = [buildAddress({ isDefault: false })];
    render(<CartLocationField cart={emptyBag} />);

    expect(mocks.saveCartLocation).not.toHaveBeenCalled();
  });

  it("saves the place the shopper picks", () => {
    render(<CartLocationField cart={bagForKathmandu} />);

    fireEvent.change(screen.getByLabelText("Place"), { target: { value: "Pokhara" } });

    expect(mocks.saveCartLocation).toHaveBeenCalledWith("location-pokhara");
  });

  it("quotes the delivery fee for the chosen place and the bag subtotal", () => {
    render(<CartLocationField cart={bagForKathmandu} />);

    expect(mocks.requestedQuote).toHaveBeenCalledWith("location-kathmandu", 3000);
    expect(screen.getByText(/Rs\. 100 delivery/)).toBeInTheDocument();
    expect(screen.getByText(/free over Rs\. 5,000/)).toBeInTheDocument();
  });

  it("says delivery is free when the quote has no fee", () => {
    mocks.deliveryQuote = { ...VALLEY_QUOTE, deliveryFee: 0 };
    render(<CartLocationField cart={bagForKathmandu} />);

    expect(screen.getByText(/Free delivery/)).toBeInTheDocument();
  });

  it("shows no fee preview before a place is chosen", () => {
    render(<CartLocationField cart={emptyBag} />);

    expect(screen.queryByText(/delivery/i)).not.toBeInTheDocument();
  });
});
