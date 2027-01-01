import { createSocketConnection } from "@outfiqe/hooks";

import { getAccessToken } from "./apiClient";
import { getPublicApiOrigin } from "./apiOrigin";

export const { getSocket, acquireSocketConnection, releaseSocketConnection } =
  createSocketConnection({ socketUrl: getPublicApiOrigin(), getAccessToken });
