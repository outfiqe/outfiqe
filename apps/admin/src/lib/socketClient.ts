import { createSocketConnection } from "@outfiqe/hooks";

import { getAccessToken } from "./apiClient";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL ?? "http://localhost:4000";

export const { getSocket, acquireSocketConnection, releaseSocketConnection } =
  createSocketConnection({ socketUrl: SOCKET_URL, getAccessToken });
