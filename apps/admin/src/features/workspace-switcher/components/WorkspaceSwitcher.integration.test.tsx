import { API_BASE, respondWithData } from "@test/brandWorkspaceMock";
import { mswServer } from "@test/integration/msw/server";
import { renderWithRouter } from "@test/renderWithRouter";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WorkspaceSwitcher } from "./WorkspaceSwitcher";

const BASE_DOMAIN = import.meta.env.VITE_TENANT_BASE_DOMAIN ?? "localhost";
const originalLocation = window.location;

const workspace = (subdomain: string, isBrandWorkspace: boolean) => ({
  id: `org-${subdomain}`,
  name: `${subdomain} workspace`,
  subdomain,
  isBrandWorkspace,
});

const workspacesRequested = vi.fn();

const serveWorkspaces = (workspaces: unknown[]) =>
  mswServer.use(
    http.get(`${API_BASE}/crm/my-workspaces`, () => {
      workspacesRequested();
      return respondWithData(workspaces);
    }),
  );

const waitForWorkspacesAnswer = async () => {
  await waitFor(() => expect(workspacesRequested).toHaveBeenCalled());
  await act(async () => undefined);
};

const standOnHost = (hostname: string) =>
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { ...originalLocation, protocol: "https:", port: "", hostname },
  });

afterEach(() => {
  workspacesRequested.mockClear();
  Object.defineProperty(window, "location", { configurable: true, value: originalLocation });
});

describe("WorkspaceSwitcher", () => {
  it("lets a person with several workspaces jump to another tenant origin", async () => {
    serveWorkspaces([workspace("atelier", true), workspace("studio", false)]);
    standOnHost(`atelier.${BASE_DOMAIN}`);
    renderWithRouter(<WorkspaceSwitcher />);

    await userEvent.click(await screen.findByRole("button", { name: "Switch workspace" }));

    expect(screen.getByRole("link", { name: /studio workspace/ })).toHaveAttribute(
      "href",
      `https://studio.${BASE_DOMAIN}/admin/crm`,
    );
    expect(screen.getByText("Brand workspace")).toBeInTheDocument();
  });

  it("marks the workspace the person is standing in", async () => {
    serveWorkspaces([workspace("atelier", true), workspace("studio", false)]);
    standOnHost(`atelier.${BASE_DOMAIN}`);
    renderWithRouter(<WorkspaceSwitcher />);

    await userEvent.click(await screen.findByRole("button", { name: "Switch workspace" }));

    expect(screen.getByRole("link", { name: /atelier workspace/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(screen.getByRole("link", { name: /studio workspace/ })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("stays out of the way when there is only one workspace", async () => {
    serveWorkspaces([workspace("atelier", true)]);
    standOnHost(`atelier.${BASE_DOMAIN}`);
    renderWithRouter(<WorkspaceSwitcher />);

    await waitForWorkspacesAnswer();

    expect(screen.queryByRole("button", { name: "Switch workspace" })).not.toBeInTheDocument();
  });

  it("stays out of the way when the workspaces could not be loaded", async () => {
    mswServer.use(
      http.get(`${API_BASE}/crm/my-workspaces`, () => {
        workspacesRequested();
        return HttpResponse.json({ success: false, message: "Down" }, { status: 500 });
      }),
    );
    renderWithRouter(<WorkspaceSwitcher />);

    await waitForWorkspacesAnswer();

    expect(screen.queryByRole("button", { name: "Switch workspace" })).not.toBeInTheDocument();
  });
});
