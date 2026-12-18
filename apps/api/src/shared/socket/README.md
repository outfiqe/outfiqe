# shared/socket

## Purpose

The Socket.IO server behind live updates: feed counts, comments, leaderboards, chat, outfit boards,
notifications and presence.

## Structure

- `socket.server.ts` — creates the server with the Redis adapter, joins the rooms every connection
  gets, and wires presence.
- `socket.rate-limit.ts`, `socket.auth.ts`, `socket.guards.ts` — connection limit, sign-in, and the
  per-connection limits.
- `socket.keys.ts` — event names, room names and every socket limit.
- `socket.listeners.ts`, `socket.presence.ts`, `socket.types.ts`.

Each module's `*.socket.ts` registers its own handlers and validates its own payloads.

## Funnel

**User-facing:** the page updates live. A client that reconnects very often is asked to try again
shortly.

**Technical:** handshake &rarr; `socketConnectionRateLimit` &rarr; `socketAuth` &rarr;
`guardInboundEvents` &rarr; module handlers &rarr; `joinRoomWithinLimit`.

## Limits

| Limit            | Value                                                    |
| ---------------- | -------------------------------------------------------- |
| Connections      | 60 a minute for each client address                      |
| Inbound events   | 100 every 10 seconds for each connection; excess dropped |
| Continued excess | connection closed above 300 events in the same window    |
| Rooms            | 100 for each connection                                  |
| Message size     | 16 KB                                                    |

## Non-obvious rationale

- **The client address is derived as it is for HTTP** (`resolveHandshakeClientIp` in
  `#middlewares/client-ip.js`). The handshake address is the reverse proxy, so using it would put
  every visitor in one bucket. One proxy hop is trusted: the last `X-Forwarded-For` entry. Caddy,
  with no `trusted_proxies` configured, replaces any incoming value with the address it received the
  connection from.
- **60 connections a minute** because many people on a mobile network share one address.
- **The event meter is in memory and per connection**, so it needs no Redis call for each event.
  Outfit events keep their own per-account limit on top.
- **Payloads are `unknown` until a schema has parsed them.** A client may send nothing, or a value
  that is not an object. Ids that are UUIDs are checked as UUIDs before they become room names.
- **An `error` listener is attached to every connection** so that an event with that name from a
  client is logged rather than left unhandled.
- **16 KB** is far above what the web and admin clients send, which is only small id objects.
- **A client does not reconnect by itself after the server refuses or closes a connection.** Live
  updates return on the next page load.
- The connection limit fails open if Redis is unavailable.
