import { mswServer } from "@test/integration/msw/server";
import { createQueryClientWrapper } from "@test/integration/queryClientWrapper";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { useSignupAgreement } from "../hooks/useSignupAgreement";
import { SignupAgreementField } from "./SignupAgreementField";

const publishedVersions = [
  { id: "terms-version", documentType: "TERMS_OF_SERVICE", title: "Terms" },
  { id: "privacy-version", documentType: "PRIVACY_POLICY", title: "Privacy" },
  { id: "cookie-version", documentType: "COOKIE_POLICY", title: "Cookies" },
];

const stubCurrentPolicies = (versions: typeof publishedVersions) =>
  mswServer.use(
    http.get("/api/policies/current", () =>
      HttpResponse.json({ success: true, message: "Current documents.", data: { versions } }),
    ),
  );

const Harness = () => {
  const agreement = useSignupAgreement();
  return (
    <>
      <SignupAgreementField agreement={agreement} />
      <button type="button" onClick={() => agreement.confirmAcceptance()}>
        Continue
      </button>
      <output>{agreement.acceptedPolicyVersionIds?.join(",")}</output>
    </>
  );
};

describe("SignupAgreementField", () => {
  it("asks for the terms and privacy versions and reports the accepted ids", async () => {
    stubCurrentPolicies(publishedVersions);
    render(<Harness />, { wrapper: createQueryClientWrapper() });

    const checkbox = await screen.findByRole("checkbox");
    expect(checkbox).not.toBeChecked();
    expect(screen.queryByRole("link", { name: /Cookies/ })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Tick the box to accept");

    await userEvent.click(checkbox);
    expect(screen.getByRole("status")).toHaveTextContent("terms-version,privacy-version");
  });

  it("shows nothing when no version is published", async () => {
    stubCurrentPolicies([]);
    render(<Harness />, { wrapper: createQueryClientWrapper() });

    await waitFor(() => expect(screen.queryByRole("checkbox")).not.toBeInTheDocument());
  });
});
