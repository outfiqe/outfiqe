"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

const LINK_TOKEN_PARAM = "token";

export const useLinkTokenFromAddress = (): string | null => {
  const searchParams = useSearchParams();
  const [token] = useState(() => searchParams.get(LINK_TOKEN_PARAM));

  useEffect(() => {
    if (token === null) return;
    const { pathname, hash } = window.location;
    window.history.replaceState(window.history.state, "", `${pathname}${hash}`);
  }, [token]);

  return token;
};
