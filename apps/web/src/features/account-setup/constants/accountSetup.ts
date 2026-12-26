export const ACCOUNT_SETUP_PATH = "/welcome";
export const ACCOUNT_SETUP_NEXT_PARAM = "next";
export const ACCOUNT_SETUP_FALLBACK_DESTINATION = "/";

export const PATHS_AVAILABLE_DURING_ACCOUNT_SETUP = [
  ACCOUNT_SETUP_PATH,
  "/legal",
  "/auth",
  "/login",
  "/register",
] as const;
