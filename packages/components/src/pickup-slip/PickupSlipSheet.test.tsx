import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PickupSlipSheet } from "./PickupSlipSheet";

const shirt = { id: "item-1", productName: "Linen Shirt", sizeLabel: "M", qty: 1 };

describe("PickupSlipSheet", () => {
  it("shows the order, the code, what is in the bag and where the slip goes", () => {
    render(<PickupSlipSheet orderLabel="01234567" pickupCode="7K2M9QAB" items={[shirt]} />);

    expect(screen.getByRole("heading", { name: "Order 01234567" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Pickup code 7K2M9QAB" })).toBeInTheDocument();
    expect(screen.getByText("1 item in this bag")).toBeInTheDocument();
    expect(screen.getByRole("listitem")).toHaveTextContent("Linen ShirtM × 1");
    expect(screen.getByText(/Put this slip on or in the bag/)).toBeInTheDocument();
  });

  it("totals every unit and takes an extra class", () => {
    render(
      <PickupSlipSheet
        orderLabel="01234567"
        pickupCode="7K2M9QAB"
        items={[shirt, { ...shirt, id: "item-2", qty: 2 }]}
        className="bg-white"
      />,
    );

    expect(screen.getByText("3 items in this bag")).toBeInTheDocument();
    expect(screen.getByRole("article")).toHaveClass("bg-white", "text-black");
  });
});
