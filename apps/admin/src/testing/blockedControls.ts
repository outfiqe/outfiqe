import { screen, waitFor } from "@testing-library/react";
import { expect } from "vitest";

type ControlRole = "button" | "menuitem";

export const expectBlocked = (name: string | RegExp, role: ControlRole = "button") =>
  expect(screen.getByRole(role, { name })).toHaveAttribute("aria-disabled", "true");

export const findUsableButton = async (name: string | RegExp): Promise<HTMLElement> => {
  await waitFor(() =>
    expect(screen.getByRole("button", { name })).not.toHaveAttribute("aria-disabled"),
  );
  return screen.getByRole("button", { name });
};
