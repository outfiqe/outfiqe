import { mswServer } from "@test/integration/msw/server";
import { grantOnlyPlatformPermissions } from "@test/platformPermissionsMock";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { BusinessDetailsPage } from "./BusinessDetailsPage";

const DETAILS_URL = "http://localhost:3000/api/platform/business-details";

const useDetailsHandler = () =>
  mswServer.use(
    http.get(DETAILS_URL, () =>
      HttpResponse.json({ success: true, data: { legalName: "Test Entity" } }),
    ),
  );

const renderPage = () =>
  renderWithRouter(<BusinessDetailsPage />, { path: "/compliance/business-details" });

describe("BusinessDetailsPage", () => {
  it("saves the whole set, checking email addresses first", async () => {
    const savedBodies: unknown[] = [];
    useDetailsHandler();
    mswServer.use(
      http.put(DETAILS_URL, async ({ request }) => {
        savedBodies.push(await request.json());
        return HttpResponse.json({ success: true, data: { legalName: "Test Entity" } });
      }),
    );
    renderPage();

    const contactEmail = await screen.findByLabelText("Contact email");
    await userEvent.type(contactEmail, "not-an-email");
    await userEvent.click(screen.getByRole("button", { name: "Save details" }));
    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
    expect(savedBodies).toEqual([]);

    await userEvent.clear(contactEmail);
    await userEvent.click(screen.getByRole("button", { name: "Save details" }));

    await waitFor(() =>
      expect(savedBodies).toEqual([
        expect.objectContaining({ legalName: "Test Entity", contactEmail: "" }),
      ]),
    );
  });

  it("is read only without the manage permission", async () => {
    grantOnlyPlatformPermissions("platform:compliance:read");
    useDetailsHandler();
    renderPage();

    expect(await screen.findByLabelText("Legal name")).toHaveAttribute("readonly");
    expect(screen.queryByRole("button", { name: "Save details" })).not.toBeInTheDocument();
  });
});
