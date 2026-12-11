import { Link } from "@tanstack/react-router";

import { ApiClientError } from "@/lib/apiClient";
import { getErrorMessage } from "@/lib/errorMessages";

const NEXT_STEP_BY_ERROR_CODE: Record<string, { to: string; label: string }> = {
  SHOP_STILL_OPEN: { to: "/users", label: "Open Users" },
  CANNOT_CLOSE_ADMIN: { to: "/team", label: "Open Team" },
};

export const ClosureErrorMessage = ({ error }: { error: unknown }) => {
  const nextStep = error instanceof ApiClientError ? NEXT_STEP_BY_ERROR_CODE[error.code] : null;

  return (
    <>
      {getErrorMessage(error)}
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
