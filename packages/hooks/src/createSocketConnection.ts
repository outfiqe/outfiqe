import { io, type Socket } from "socket.io-client";

const RECONNECTION_DELAY_MS = 1_000;
const RECONNECTION_DELAY_MAX_MS = 10_000;
const RECONNECTION_JITTER_RATIO = 0.5;

interface SocketConnectionOptions {
  socketUrl: string;
  getAccessToken: () => string | null;
}

export interface SocketConnection {
  getSocket: () => Socket;
  acquireSocketConnection: () => Socket;
  releaseSocketConnection: () => void;
}

export const createSocketConnection = ({
  socketUrl,
  getAccessToken,
}: SocketConnectionOptions): SocketConnection => {
  let socket: Socket | null = null;
  let connectionCount = 0;

  const getSocket = (): Socket => {
    socket ??= io(socketUrl, {
      autoConnect: false,
      withCredentials: true,
      auth: (sendCredentials) => sendCredentials({ token: getAccessToken() }),
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: RECONNECTION_DELAY_MS,
      reconnectionDelayMax: RECONNECTION_DELAY_MAX_MS,
      randomizationFactor: RECONNECTION_JITTER_RATIO,
    });

    return socket;
  };

  const acquireSocketConnection = (): Socket => {
    const activeSocket = getSocket();
    connectionCount += 1;
    activeSocket.connect();
    return activeSocket;
  };

  const releaseSocketConnection = (): void => {
    if (connectionCount === 0) return;

    connectionCount -= 1;
    if (connectionCount === 0) socket?.disconnect();
  };

  return { getSocket, acquireSocketConnection, releaseSocketConnection };
};
