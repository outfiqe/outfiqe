"use client";

import { isStaffUserRole } from "@outfiqe/utils";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  createContext,
  type Dispatch,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useReducer,
} from "react";

import { clearAllOfflineData } from "@/features/pwa/offline/utils/clearOfflineData";
import {
  setAccessToken,
  setSuspendedHandler,
  setUnauthorizedHandler,
  waitForSession,
} from "@/shared/lib/apiClient";

import { authApi } from "../api/authApi";
import { buildAccountSuspendedPath } from "../suspension/utils/accountSuspended";
import {
  type AuthAction,
  AuthActionType,
  type AuthState,
  AuthStatus,
  UserRole,
  type UserSession,
} from "../types";
import { rememberViewerIsWorkAccount } from "../utils/workAccountViewerHint";
import { authReducer, initialAuthState } from "./authReducer";

// Mirrors the non-httpOnly companion cookie the API sets/clears alongside
// refresh_token (see apps/api/src/shared/utils/cookie.utils.ts).
const HAS_SESSION_COOKIE_NAME = "has_session";

type AuthContextValue = {
  state: AuthState;
  dispatch: Dispatch<AuthAction>;
  isAuthenticated: boolean;
  isAuthResolved: boolean;
  isBrandOwner: boolean;
  isStaff: boolean;
  isCreator: boolean;
  isShopper: boolean;
  isRider: boolean;
  isWorkAccount: boolean;
  hasCrmAccess: boolean;
  logout: () => Promise<void>;
  updateUser: (patch: Partial<UserSession>) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [state, dispatch] = useReducer(authReducer, initialAuthState);
  const router = useRouter();
  const queryClient = useQueryClient();
  const isWorkAccount = isStaffUserRole(state.user?.role) || state.user?.role === UserRole.RIDER;

  useEffect(() => {
    setAccessToken(state.accessToken);
  }, [state.accessToken]);

  useEffect(() => {
    if (state.status === AuthStatus.AUTHENTICATED) {
      rememberViewerIsWorkAccount(isWorkAccount);
    }
    if (state.status === AuthStatus.UNAUTHENTICATED) rememberViewerIsWorkAccount(false);
  }, [state.status, isWorkAccount]);

  useLayoutEffect(() => {
    setUnauthorizedHandler(() => {
      dispatch({ type: AuthActionType.AUTH_LOGOUT });
      void clearAllOfflineData();
    });

    setSuspendedHandler((details) => {
      dispatch({ type: AuthActionType.AUTH_LOGOUT });
      void clearAllOfflineData();
      router.push(buildAccountSuspendedPath(details));
    });

    let cancelled = false;

    // refresh_token is httpOnly, so this non-secret companion cookie is the
    // only way to know a session might exist without a doomed 401 round trip.
    if (document.cookie.includes(`${HAS_SESSION_COOKIE_NAME}=1`)) {
      dispatch({ type: AuthActionType.AUTH_LOADING });

      const sessionRequest = authApi.session().then((session) => {
        setAccessToken(session.accessToken);
        return session;
      });
      waitForSession(sessionRequest);

      (async () => {
        try {
          const { accessToken, user } = await sessionRequest;
          if (cancelled) return;
          dispatch({ type: AuthActionType.AUTH_SUCCESS, payload: { user, accessToken } });
        } catch {
          if (cancelled) return;
          dispatch({ type: AuthActionType.AUTH_LOGOUT });
        }
      })();
    } else {
      dispatch({ type: AuthActionType.AUTH_LOGOUT });
    }

    return () => {
      cancelled = true;
      setUnauthorizedHandler(null);
      setSuspendedHandler(null);
    };
  }, [router]);

  const logout = async (): Promise<void> => {
    try {
      await authApi.logout();
    } finally {
      dispatch({ type: AuthActionType.AUTH_LOGOUT });
      queryClient.clear();
      await clearAllOfflineData();
    }
  };

  const updateUser = (patch: Partial<UserSession>): void => {
    dispatch({ type: AuthActionType.USER_UPDATED, payload: { user: patch } });
  };

  const value: AuthContextValue = {
    state,
    dispatch,
    isAuthenticated: state.status === AuthStatus.AUTHENTICATED,
    isAuthResolved:
      state.status === AuthStatus.AUTHENTICATED || state.status === AuthStatus.UNAUTHENTICATED,
    isBrandOwner: state.user?.role === UserRole.BRAND_OWNER,
    isStaff: isStaffUserRole(state.user?.role),
    isCreator: state.user?.isCreator === true,
    isShopper: state.user?.role === UserRole.CUSTOMER,
    isRider: state.user?.role === UserRole.RIDER,
    isWorkAccount,
    hasCrmAccess: state.user?.hasCrmAccess === true,
    logout,
    updateUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within <AuthProvider>");
  }
  return ctx;
};
