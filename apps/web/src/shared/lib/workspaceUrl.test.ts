import { describe, expect, it } from "vitest";

import { buildWorkspaceHomeUrl } from "./workspaceUrl";

describe("buildWorkspaceHomeUrl", () => {
  it("points at the admin app on the member's own workspace subdomain", () => {
    const baseDomain = process.env.NEXT_PUBLIC_TENANT_BASE_DOMAIN ?? "localhost";
    const { protocol, port } = window.location;

    expect(buildWorkspaceHomeUrl("kastha")).toBe(
      `${protocol}//kastha.${baseDomain}${port ? `:${port}` : ""}/admin`,
    );
  });
});
