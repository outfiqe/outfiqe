import type { AccountClosureBlocker } from "@outfiqe/types";
import { Link } from "@tanstack/react-router";

import { ApiClientError } from "@/lib/apiClient";
import { getErrorMessage } from "@/lib/errorMessages";

import {
  CLOSURE_BLOCKED_CODE,
  CLOSURE_BLOCKER_LABELS,
} from "../constants/closureMessages.constants";

const NEXT_STEP_BY_ERROR_CODE: Record<string, { to: string; label: string }> = {
  SHOP_STILL_OPEN: { to: "/users", label: "Open Users" },
  CANNOT_CLOSE_ADMIN: { to: "/team", label: "Open Team" },
};

const isClosureBlocker = (reason: unknown): reason is AccountClosureBlocker =>
  typeof reason === "string" && Object.hasOwn(CLOSURE_BLOCKER_LABELS, reason);

const readBlockerLabels = (error: ApiClientError): string[] => {
  if (error.code !== CLOSURE_BLOCKED_CODE) return [];
  const { details } = error;
  if (typeof details !== "object" || details === null || !("reasons" in details)) return [];
  const { reasons } = details;
  if (!Array.isArray(reasons)) return [];
  return reasons.filter(isClosureBlocker).map((reason) => CLOSURE_BLOCKER_LABELS[reason]);
};

export const ClosureErrorMessage = ({ error }: { error: unknown }) => {
  const nextStep = error instanceof ApiClientError ? NEXT_STEP_BY_ERROR_CODE[error.code] : null;
  const blockerLabels = error instanceof ApiClientError ? readBlockerLabels(error) : [];

  return (
    <>
      {getErrorMessage(error)}
      {blockerLabels.length > 0 && (
        <ul className="mt-1 list-disc pl-5">
          {blockerLabels.map((label) => (
            <li key={label}>{label}</li>
          ))}
        </ul>
      )}
      {nextStep && (
        <>
          {" "}
          <Link to={nextStep.to} className="underline underline-offset-2">
            {nextStep.label}
          </Link>
        </>
      )}
    </>
  );
};
