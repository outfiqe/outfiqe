import type { ExtendedError } from "socket.io";

import { resolveOptionalPrincipal } from "#middlewares/resolve-optional-principal.js";
import { isAccountMarkedClosed } from "#redis/closed-account.js";

import type { SocketData } from "./socket.types.js";

type AuthenticatingSocket = {
  handshake: { auth: Record<string, unknown> };
  data: SocketData;
};

export const socketAuth = async (
  socket: AuthenticatingSocket,
  next: (err?: ExtendedError) => void,
) => {
  const { token } = socket.handshake.auth;
  const { data } = socket;

  const principal =
    typeof token === "string" && token ? await resolveOptionalPrincipal(token) : null;
  data.auth = principal && (await isAccountMarkedClosed(principal.userId)) ? null : principal;

  next();
};
