import { mswServer } from "@test/integration/msw/server";
import { createQueryClientWrapper } from "@test/integration/queryClientWrapper";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { SHOPPER_SIGNUP_DOCUMENT_TYPES } from "../constants/policyDocuments";
import { useSignupAgreement } from "../hooks/useSignupAgreement";
import { SignupAgreementField } from "./SignupAgreementField";

const publishedVersions = [
  { id: "terms-version", documentType: "TERMS_OF_SERVICE", title: "Terms" },
  { id: "privacy-version", documentType: "PRIVACY_POLICY", title: "Privacy" },
  { id: "cookie-version", documentType: "COOKIE_POLICY", title: "Cookies" },
  { id: "guidelines-version", documentType: "COMMUNITY_GUIDELINES", title: "Guidelines" },
];

const stubCurrentPolicies = (versions: typeof publishedVersions) =>
  mswServer.use(
    http.get("/api/policies/current", () =>
      HttpResponse.json({ success: true, message: "Current documents.", data: { versions } }),
    ),
  );

const Harness = ({ shopper = false }: { shopper?: boolean }) => {
  const agreement = useSignupAgreement(shopper ? SHOPPER_SIGNUP_DOCUMENT_TYPES : undefined);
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

  it("asks shoppers for one checkbox covering the terms, the guidelines and the privacy policy", async () => {
    stubCurrentPolicies(publishedVersions);
    render(<Harness shopper />, { wrapper: createQueryClientWrapper() });

    const checkbox = await screen.findByRole("checkbox", {
      name: /I agree to the Terms of Use.* and the Community Guidelines.*read the Privacy Policy/,
    });
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    expect(screen.getByRole("link", { name: /Terms of Use/ })).toHaveAttribute(
      "href",
      "/legal/terms",
    );
    expect(screen.getByRole("link", { name: /Community Guidelines/ })).toHaveAttribute(
      "href",
      "/legal/community-guidelines",
    );
    expect(screen.getByRole("link", { name: /Privacy Policy/ })).toHaveAttribute(
      "href",
      "/legal/privacy",
    );

    await userEvent.click(checkbox);

    expect(screen.getByRole("status")).toHaveTextContent(
      "terms-version,privacy-version,guidelines-version",
    );
  });

  it("falls back to the terms and privacy wording while no guidelines are published", async () => {
    stubCurrentPolicies(publishedVersions.filter(({ id }) => id !== "guidelines-version"));
    render(<Harness shopper />, { wrapper: createQueryClientWrapper() });

    expect(await screen.findByRole("checkbox")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Community Guidelines/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("checkbox"));
    expect(screen.getByRole("status")).toHaveTextContent("terms-version,privacy-version");
  });
});
