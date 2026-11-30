import { toast } from "@outfiqe/design-system";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/shared/hooks/useFeatureFlag", () => ({
  useFeatureFlag: () => false,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

import type { Cart } from "@/features/cart";
import type * as DeliveryZonesModule from "@/features/delivery-zones";
import type { DeliveryZone } from "@/features/delivery-zones";

import { CheckoutForm } from "./CheckoutForm";

let isOnline = true;
const checkoutMutateAsync = vi.fn();
const initiatePaymentMutateAsync = vi.fn();
const createAddressMutateAsync = vi.fn();

type SavedAddress = {
  id: string;
  label: string | null;
  fullName: string;
  phone: string;
  address: string;
  city: string;
  landmark: string | null;
  isDefault: boolean;
};

let savedAddresses: SavedAddress[] = [];
let signedInPhone: string | null = null;

vi.mock("@/features/auth/context/AuthContext", () => ({
  useAuth: () => ({ state: { user: { name: "Ram Shrestha", phone: signedInPhone } } }),
}));

vi.mock("@/features/addresses", () => ({
  NEW_ADDRESS_OPTION: "new",
  useAddresses: () => ({ data: savedAddresses }),
  useCreateAddress: () => ({ mutateAsync: createAddressMutateAsync }),
  SavedAddressPicker: ({
    addresses,
    selectedId,
    onSelect,
  }: {
    addresses: SavedAddress[];
    selectedId: string;
    onSelect: (value: string) => void;
  }) => (
    <div>
      {addresses.map((address) => (
        <label key={address.id}>
          <input
            type="radio"
            name="saved-address"
            checked={selectedId === address.id}
            onChange={() => onSelect(address.id)}
          />
          {address.fullName}
        </label>
      ))}
      <label>
        <input
          type="radio"
          name="saved-address"
          checked={selectedId === "new"}
          onChange={() => onSelect("new")}
        />
        Use a new address
      </label>
    </div>
  ),
}));

vi.mock("@/features/delivery-zones", async () => {
  const actual = await vi.importActual<typeof DeliveryZonesModule>("@/features/delivery-zones");
  return {
    ...actual,
    useDeliveryEstimate: () => ({ data: null }),
    CityAutocomplete: ({
      value,
      onChange,
    }: {
      value: string;
      onChange: (city: string) => void;
    }) => (
      <input aria-label="City" value={value} onChange={(event) => onChange(event.target.value)} />
    ),
  };
});

vi.mock("@/features/payments", () => ({
  redirectToPaymentGateway: vi.fn(),
  useInitiatePayment: () => ({
    mutateAsync: initiatePaymentMutateAsync,
    isPending: false,
  }),
}));

vi.mock("@/features/pwa", () => ({
  useIsOnline: () => isOnline,
}));

vi.mock("../hooks/useCheckout", () => ({
  useCheckout: () => ({ mutateAsync: checkoutMutateAsync, isPending: false }),
}));

let isCashOnDeliveryAllowed = true;

const DELIVERABLE = { canDeliver: true, canPayCashOnDelivery: true, undeliverableBrands: [] };
let deliveryCoverage: {
  canDeliver: boolean;
  canPayCashOnDelivery: boolean;
  undeliverableBrands: { id: string; name: string }[];
} = DELIVERABLE;

vi.mock("../hooks/useDeliveryCoverage", () => ({
  useDeliveryCoverage: () => ({
    coverage: deliveryCoverage,
    isChecking: false,
    hasCheckFailed: false,
  }),
}));

vi.mock("../hooks/useCodEligibility", () => ({
  useCodEligibility: () => ({
    data: { isCashOnDeliveryAllowed, refusalLimit: 2, windowDays: 365 },
  }),
}));

const aCart = (): Cart =>
  ({
    subtotal: 1000,
    city: "",
  }) as Cart;

const ZONES: DeliveryZone[] = [
  {
    id: "zone-default",
    name: "Default",
    isDefault: true,
    cities: [],
    standardDeliveryFee: 100,
    freeDeliveryThreshold: 100_000,
    codHandlingFee: 50,
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "zone-pokhara",
    name: "Pokhara",
    isDefault: false,
    cities: ["Pokhara"],
    standardDeliveryFee: 250,
    freeDeliveryThreshold: 100_000,
    codHandlingFee: 80,
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
];

const renderCheckoutForm = (zones: DeliveryZone[] = ZONES) => {
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return render(<CheckoutForm cart={aCart()} zones={zones} />, { wrapper });
};

const fillRequiredFields = async () => {
  const shopper = userEvent.setup({ delay: null });
  await shopper.type(screen.getByLabelText(/full name/i), "Ram Shrestha");
  await shopper.type(screen.getByLabelText(/^phone$/i), "9800000000");
  await shopper.type(screen.getByLabelText(/^address$/i), "Baneshwor, Kathmandu");
  await shopper.type(screen.getByLabelText("City"), "Kathmandu");
};

const aSavedAddress = (overrides: Partial<SavedAddress> = {}): SavedAddress => ({
  id: "addr-1",
  label: "Home",
  fullName: "Sita Devi",
  phone: "9811111111",
  address: "Jhamsikhel, Ward 3",
  city: "Lalitpur",
  landmark: null,
  isDefault: true,
  ...overrides,
});

beforeEach(() => {
  isOnline = true;
  isCashOnDeliveryAllowed = true;
  deliveryCoverage = DELIVERABLE;
  savedAddresses = [];
  signedInPhone = null;
  checkoutMutateAsync.mockReset();
  initiatePaymentMutateAsync.mockReset();
  createAddressMutateAsync.mockReset();
  vi.spyOn(toast, "error").mockImplementation(() => "");
});

describe("CheckoutForm", () => {
  it("submits the order when there is a connection", async () => {
    checkoutMutateAsync.mockResolvedValue({ id: "order-1", paymentMethod: "COD" });
    renderCheckoutForm();
    await fillRequiredFields();

    fireEvent.submit(screen.getByRole("button", { name: /place order/i }).closest("form")!);

    await vi.waitFor(() => expect(checkoutMutateAsync).toHaveBeenCalledTimes(1));
  });

  it("places one order when the shopper taps twice", async () => {
    let finishOrder = (_order: { id: string; paymentMethod: string }) => {};
    checkoutMutateAsync.mockReturnValue(
      new Promise((resolve) => {
        finishOrder = resolve;
      }),
    );
    renderCheckoutForm();
    await fillRequiredFields();
    const checkoutForm = screen.getByRole("button", { name: /place order/i }).closest("form")!;

    fireEvent.submit(checkoutForm);
    await vi.waitFor(() => expect(checkoutMutateAsync).toHaveBeenCalledTimes(1));
    fireEvent.submit(checkoutForm);
    fireEvent.submit(checkoutForm);

    await new Promise((resolve) => setTimeout(resolve));
    expect(checkoutMutateAsync).toHaveBeenCalledTimes(1);

    finishOrder({ id: "order-1", paymentMethod: "COD" });
  });

  it("retries a failed checkout with the same idempotency key", async () => {
    checkoutMutateAsync
      .mockRejectedValueOnce(new Error("connection dropped"))
      .mockResolvedValueOnce({ id: "order-1", paymentMethod: "COD" });
    renderCheckoutForm();
    await fillRequiredFields();
    const checkoutForm = screen.getByRole("button", { name: /place order/i }).closest("form")!;

    fireEvent.submit(checkoutForm);
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalled());
    fireEvent.submit(checkoutForm);
    await vi.waitFor(() => expect(checkoutMutateAsync).toHaveBeenCalledTimes(2));

    const [firstAttempt, retry] = checkoutMutateAsync.mock.calls;
    expect(retry?.[0].idempotencyKey).toBe(firstAttempt?.[0].idempotencyKey);
  });

  it("pre-fills the phone number from the shopper's account", () => {
    signedInPhone = "9812345678";
    renderCheckoutForm();

    expect(screen.getByLabelText(/^phone$/i)).toHaveValue("9812345678");
  });

  it("flags a phone number riders couldn't call and doesn't place the order", async () => {
    renderCheckoutForm();
    await fillRequiredFields();
    const phoneField = screen.getByLabelText(/^phone$/i);
    await userEvent.clear(phoneField);
    await userEvent.type(phoneField, "982000000");

    fireEvent.submit(screen.getByRole("button", { name: /place order/i }).closest("form")!);

    expect(await screen.findByText("Enter a valid mobile number")).toBeInTheDocument();
    expect(checkoutMutateAsync).not.toHaveBeenCalled();
  });

  it("refuses to submit an order while offline, without ever calling checkout", async () => {
    isOnline = false;
    renderCheckoutForm();
    await fillRequiredFields();

    fireEvent.submit(screen.getByRole("button", { name: /you're offline/i }).closest("form")!);

    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Checkout needs a connection. Try again once you're back online.",
      ),
    );
    expect(checkoutMutateAsync).not.toHaveBeenCalled();
  });

  it("switches to paying online and explains why after refused deliveries", async () => {
    isCashOnDeliveryAllowed = false;
    checkoutMutateAsync.mockResolvedValue({ id: "order-5", paymentMethod: "ESEWA" });
    renderCheckoutForm();

    const cashOnDelivery = screen.getByRole("button", { name: /Cash on delivery/ });
    expect(cashOnDelivery).toBeDisabled();
    expect(screen.getByText(/after refused deliveries/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /eSewa/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("shows the default zone's delivery fee before a city is chosen", () => {
    renderCheckoutForm();

    expect(screen.getByText("Rs. 100")).toBeInTheDocument();
  });

  it("updates the delivery fee live once a city with its own zone is entered", async () => {
    renderCheckoutForm();

    await userEvent.type(screen.getByLabelText("City"), "Pokhara");

    expect(screen.getByText("Rs. 250")).toBeInTheDocument();
    expect(screen.queryByText("Rs. 100")).not.toBeInTheDocument();
  });

  it("offers to save a new address when the shopper has none saved", async () => {
    checkoutMutateAsync.mockResolvedValue({ id: "order-2", paymentMethod: "COD" });
    createAddressMutateAsync.mockResolvedValue({});
    renderCheckoutForm();

    const saveToggle = screen.getByLabelText(/save this address for next time/i);
    expect(saveToggle).toBeChecked();

    await fillRequiredFields();
    fireEvent.submit(screen.getByRole("button", { name: /place order/i }).closest("form")!);

    await vi.waitFor(() => expect(createAddressMutateAsync).toHaveBeenCalledTimes(1));
    expect(createAddressMutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ address: "Baneshwor, Kathmandu", isDefault: true }),
    );
  });

  it("pre-selects the default saved address and hides the raw fields", async () => {
    savedAddresses = [aSavedAddress()];
    checkoutMutateAsync.mockResolvedValue({ id: "order-3", paymentMethod: "COD" });
    renderCheckoutForm();

    expect(screen.queryByLabelText(/full name/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Sita Devi")).toBeChecked();

    fireEvent.submit(screen.getByRole("button", { name: /place order/i }).closest("form")!);

    await vi.waitFor(() => expect(checkoutMutateAsync).toHaveBeenCalledTimes(1));
    expect(checkoutMutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({ fullName: "Sita Devi", city: "Lalitpur" }),
      }),
    );
    expect(createAddressMutateAsync).not.toHaveBeenCalled();
  });

  it("reveals a blank form when the shopper picks 'use a new address'", async () => {
    savedAddresses = [aSavedAddress()];
    renderCheckoutForm();

    await userEvent.click(screen.getByLabelText(/use a new address/i));

    expect(screen.getByLabelText(/full name/i)).toHaveValue("Ram Shrestha");
    expect(screen.getByLabelText(/^address$/i)).toHaveValue("");
    expect(screen.getByLabelText(/save this address for next time/i)).toBeInTheDocument();
  });

  it("lets the shopper tweak a saved address's details for the order", async () => {
    savedAddresses = [aSavedAddress()];
    renderCheckoutForm();

    expect(screen.queryByLabelText(/full name/i)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /edit these details/i }));

    expect(screen.getByLabelText(/full name/i)).toHaveValue("Sita Devi");
    expect(screen.getByLabelText(/^address$/i)).toHaveValue("Jhamsikhel, Ward 3");
    expect(screen.queryByLabelText(/save this address for next time/i)).not.toBeInTheDocument();
  });

  it("still completes the order when saving the new address fails", async () => {
    checkoutMutateAsync.mockResolvedValue({ id: "order-4", paymentMethod: "COD" });
    createAddressMutateAsync.mockRejectedValue(new Error("nope"));
    renderCheckoutForm();
    await fillRequiredFields();

    fireEvent.submit(screen.getByRole("button", { name: /place order/i }).closest("form")!);

    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Your order is placed, but we couldn't save this address for next time.",
      ),
    );
    expect(checkoutMutateAsync).toHaveBeenCalledTimes(1);
  });

  it("keeps payment locked until a delivery address is given", () => {
    renderCheckoutForm();

    expect(screen.getByText("Add a delivery address to choose how to pay.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /cash on delivery/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /place order/i })).toBeDisabled();
  });

  it("names the brands it can't deliver and won't place the order", async () => {
    deliveryCoverage = {
      canDeliver: false,
      canPayCashOnDelivery: false,
      undeliverableBrands: [{ id: "brand-1", name: "Linen House" }],
    };
    renderCheckoutForm();
    await fillRequiredFields();

    expect(
      await screen.findByText(/We can't deliver items from Linen House to Kathmandu yet/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /esewa/i })).toBeDisabled();
    fireEvent.submit(screen.getByRole("button", { name: /place order/i }).closest("form")!);
    expect(checkoutMutateAsync).not.toHaveBeenCalled();
  });

  it("switches to paying online where no partner collects cash", async () => {
    deliveryCoverage = { ...DELIVERABLE, canPayCashOnDelivery: false };
    renderCheckoutForm();
    await fillRequiredFields();

    expect(
      await screen.findByText("Not available for this address yet. Please pay online."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /esewa/i })).toHaveAttribute("aria-pressed", "true");
  });
});
