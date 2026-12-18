import {
  API_BASE,
  mockBrandWorkspace,
  respondWithData,
  respondWithError,
} from "@test/brandWorkspaceMock";
import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { BrandSizeStandardsPage } from "./BrandSizeStandardsPage";

const STANDARDS_URL = `${API_BASE}/size-standards`;
const EDITOR = ["products:view", "products:edit"];

const buildStandard = (overrides: Record<string, unknown> = {}) => ({
  id: "ss-1",
  name: "Tops",
  labels: [
    { id: "l-s", label: "S" },
    { id: "l-m", label: "M" },
  ],
  ...overrides,
});

const serveStandards = (standards: unknown[]) =>
  mswServer.use(http.get(STANDARDS_URL, () => respondWithData(standards)));

const renderPage = () =>
  renderWithRouter(<BrandSizeStandardsPage />, { path: "/brand/size-standards" });

describe("BrandSizeStandardsPage", () => {
  it("lists each standard with its sizes in order", async () => {
    mockBrandWorkspace({ permissionKeys: EDITOR });
    serveStandards([buildStandard()]);
    renderPage();

    expect(await screen.findByRole("heading", { name: "Tops" })).toBeInTheDocument();
    expect(screen.getByText("S · M")).toBeInTheDocument();
  });

  it("shows a loading state while standards load", async () => {
    mockBrandWorkspace({ permissionKeys: EDITOR });
    mswServer.use(http.get(STANDARDS_URL, () => delay("infinite")));
    renderPage();

    expect(
      await screen.findByRole("status", { name: "Loading size standards" }),
    ).toBeInTheDocument();
  });

  it("shows an empty line when there is none yet", async () => {
    mockBrandWorkspace({ permissionKeys: EDITOR });
    serveStandards([]);
    renderPage();

    expect(await screen.findByText(/No size standards yet/)).toBeInTheDocument();
  });

  it("shows an error banner when the list fails", async () => {
    mockBrandWorkspace({ permissionKeys: EDITOR });
    mswServer.use(
      http.get(STANDARDS_URL, () =>
        HttpResponse.json({ success: false, message: "Standards are down." }, { status: 500 }),
      ),
    );
    renderPage();

    expect(await screen.findByText("Standards are down.")).toBeInTheDocument();
  });

  it("creates a standard from a template and a typed size", async () => {
    mockBrandWorkspace({ permissionKeys: EDITOR });
    serveStandards([]);
    const created: unknown[] = [];
    mswServer.use(
      http.post(STANDARDS_URL, async ({ request }) => {
        created.push(await request.json());
        return respondWithData(buildStandard(), 201);
      }),
    );
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "New size standard" }));
    await userEvent.click(screen.getByRole("button", { name: "Free size" }));
    await userEvent.type(screen.getByLabelText("New size"), "Kids{Enter}");
    await userEvent.click(screen.getByRole("button", { name: "Save size standard" }));

    await waitFor(() =>
      expect(created).toEqual([{ name: "Free size", labels: ["Free size", "Kids"] }]),
    );
  });

  it("refuses a repeated size and an empty standard before calling the server", async () => {
    mockBrandWorkspace({ permissionKeys: EDITOR });
    serveStandards([]);
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "New size standard" }));
    await userEvent.click(screen.getByRole("button", { name: "Save size standard" }));
    expect(await screen.findByText("Give this size standard a name")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("New size"), "M{Enter}");
    await userEvent.type(screen.getByLabelText("New size"), "m{Enter}");
    expect(await screen.findByText("m is already in this size standard")).toBeInTheDocument();
  });

  it("reorders and edits an existing standard", async () => {
    mockBrandWorkspace({ permissionKeys: EDITOR });
    serveStandards([buildStandard()]);
    const updates: unknown[] = [];
    mswServer.use(
      http.patch(`${STANDARDS_URL}/ss-1`, async ({ request }) => {
        updates.push(await request.json());
        return respondWithData(buildStandard());
      }),
    );
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Edit Tops" }));
    await userEvent.click(screen.getByRole("button", { name: "Move M earlier" }));
    await userEvent.click(screen.getByRole("button", { name: "Save size standard" }));

    await waitFor(() => expect(updates).toEqual([{ name: "Tops", labels: ["M", "S"] }]));
  });

  it("says when the name is already taken", async () => {
    mockBrandWorkspace({ permissionKeys: EDITOR });
    serveStandards([buildStandard()]);
    mswServer.use(
      http.patch(`${STANDARDS_URL}/ss-1`, () =>
        respondWithError(
          "SIZE_STANDARD_NAME_TAKEN",
          "You already have a size standard with that name.",
          409,
        ),
      ),
    );
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Edit Tops" }));
    await userEvent.click(screen.getByRole("button", { name: "Save size standard" }));

    expect(
      await screen.findByText("You already have a size standard with that name."),
    ).toBeInTheDocument();
  });

  it("archives a standard after confirming", async () => {
    mockBrandWorkspace({ permissionKeys: EDITOR });
    serveStandards([buildStandard()]);
    const archived: string[] = [];
    mswServer.use(
      http.delete(`${STANDARDS_URL}/ss-1`, () => {
        archived.push("ss-1");
        return respondWithData(null);
      }),
    );
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Archive Tops" }));
    const confirmDialog = await screen.findByRole("dialog");
    await userEvent.click(within(confirmDialog).getByRole("button", { name: "Archive" }));

    await waitFor(() => expect(archived).toEqual(["ss-1"]));
  });

  it("explains a permission refusal from the server", async () => {
    mockBrandWorkspace({ permissionKeys: EDITOR });
    serveStandards([buildStandard()]);
    mswServer.use(
      http.delete(`${STANDARDS_URL}/ss-1`, () =>
        respondWithError("BRAND_PERMISSION_DENIED", "Not allowed."),
      ),
    );
    renderPage();

    await userEvent.click(await screen.findByRole("button", { name: "Archive Tops" }));
    const confirmDialog = await screen.findByRole("dialog");
    await userEvent.click(within(confirmDialog).getByRole("button", { name: "Archive" }));

    expect(await screen.findByText("Your role doesn't allow you to do this.")).toBeInTheDocument();
  });

  it("lets a viewer read the standards without any edit buttons", async () => {
    mockBrandWorkspace({ permissionKeys: ["products:view"] });
    serveStandards([buildStandard()]);
    renderPage();

    expect(await screen.findByRole("heading", { name: "Tops" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "New size standard" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit Tops" })).not.toBeInTheDocument();
  });

  it("says so when the role cannot view products", async () => {
    mockBrandWorkspace({ permissionKeys: ["orders:view"] });
    renderPage();

    expect(
      await screen.findByRole("heading", { name: "You don't have access to this page" }),
    ).toBeInTheDocument();
  });
});
