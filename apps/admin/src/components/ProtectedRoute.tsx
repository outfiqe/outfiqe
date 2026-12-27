import { type ReactNode, useEffect } from "react";

import { useAuth } from "@/features/auth/components/AuthContext";

import { ImpersonationLinkExpired } from "./ImpersonationLinkExpired";
import { NoWorkspaceAccess } from "./NoWorkspaceAccess";
import { resolveLoginOrigin } from "./ProtectedRoute.utils";
import { RedirectingToLogin } from "./RedirectingToLogin";

const CONFIGURED_WEB_URL = import.meta.env.VITE_WEB_URL ?? "http://localhost:3000";

export const ProtectedRoute = ({ children }: { children: ReactNode }) => {
  const { state } = useAuth();
  const { status } = state;
  const signedOutReason = state.status === "signed-out" ? state.reason : null;

  useEffect(() => {
    if (status !== "signed-out") return;
    if (signedOutReason === "impersonation-code-invalid") return;
    if (signedOutReason === "no-workspace-access") return;
    const loginOrigin = resolveLoginOrigin(CONFIGURED_WEB_URL, window.location.hostname);
    const returnQuery =
      signedOutReason === "user-signed-out"
        ? ""
        : `?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`;
    window.location.href = `${loginOrigin}/login${returnQuery}`;
  }, [status, signedOutReason]);

  if (status === "signed-in") return <>{children}</>;
  if (signedOutReason === "user-signed-out") return <RedirectingToLogin />;
  if (signedOutReason === "impersonation-code-invalid") return <ImpersonationLinkExpired />;
  if (signedOutReason === "no-workspace-access") {
    return <NoWorkspaceAccess mainSiteUrl={CONFIGURED_WEB_URL} />;
  }

  return null;
};
