import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CommissionStatus } from "../api/commissionSchemas";
import { CommissionStatusBadge } from "./CommissionStatusBadge";

describe("CommissionStatusBadge", () => {
  it("renders the status text", () => {
    render(<CommissionStatusBadge status={CommissionStatus.PENDING} />);

    expect(screen.getByText("Pending")).toBeInTheDocument();
  });

  it.each([
    [CommissionStatus.AVAILABLE, "Available", "text-green-800"],
    [CommissionStatus.PAID, "Paid", "text-green-800"],
    [CommissionStatus.PENDING, "Pending", "text-amber-800"],
    [CommissionStatus.APPROVED, "Approved", "text-amber-800"],
    [CommissionStatus.VOIDED, "Voided", "text-red-800"],
  ])("applies the right color class for %s", (status, label, expectedClass) => {
    render(<CommissionStatusBadge status={status} />);

    expect(screen.getByText(label)).toHaveClass(expectedClass);
  });
});
