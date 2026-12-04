import type { ExtendedError } from "socket.io";

import { resolveOptionalPrincipal } from "#middlewares/resolve-optional-principal.js";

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

  data.auth = typeof token === "string" && token ? await resolveOptionalPrincipal(token) : null;

  next();
};
