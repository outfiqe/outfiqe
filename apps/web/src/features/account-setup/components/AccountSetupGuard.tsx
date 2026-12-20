"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

import { useAuth } from "@/features/auth/context/AuthContext";
import { setAccountSetupRequiredHandler } from "@/shared/lib/apiClient";

import { buildAccountSetupPath, isAvailableDuringAccountSetup } from "../utils/accountSetupPaths";

export const AccountSetupGuard = () => {
  const router = useRouter();
  const pathname = usePathname();
  const { state, updateUser } = useAuth();
  const isSetupRequired = state.user?.accountSetupRequired === true;

  useEffect(() => {
    if (isSetupRequired && !isAvailableDuringAccountSetup(pathname)) {
      router.replace(buildAccountSetupPath(pathname));
    }
  }, [isSetupRequired, pathname, router]);

  useEffect(() => {
    setAccountSetupRequiredHandler(() => {
      updateUser({ accountSetupRequired: true });
      const { pathname: currentPathname, search } = window.location;
      if (!isAvailableDuringAccountSetup(currentPathname)) {
        router.replace(buildAccountSetupPath(`${currentPathname}${search}`));
      }
    });
    return () => setAccountSetupRequiredHandler(null);
  }, [router, updateUser]);

  return null;
};
