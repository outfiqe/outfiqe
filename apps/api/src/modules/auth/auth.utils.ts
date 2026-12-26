import type { UserRecord } from "#modules/users/user.types.js";

import type { AuthUser } from "./auth.types.js";

export const toAuthUser = (user: UserRecord): AuthUser => {
  const {
    id,
    name,
    handle,
    email,
    phone,
    avatarUrl,
    role,
    isCreator,
    creatorStatus,
    postingRestrictedUntil,
    passwordHash,
  } = user;
  return {
    id,
    name,
    handle,
    email,
    phone,
    avatarUrl,
    role,
    isCreator,
    creatorStatus,
    postingRestrictedUntil,
    hasPassword: passwordHash !== null,
    hasCrmAccess: false,
    accountSetupRequired: false,
    hasPlatformAccess: false,
    isCoFounder: false,
    hiddenPlatformNavKeys: [],
    platformPermissionKeys: [],
    crmHomeSubdomain: null,
  };
};
