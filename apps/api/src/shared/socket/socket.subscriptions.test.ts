import { beforeEach, describe, expect, it, vi } from "vitest";

type Listener = (payload?: unknown) => unknown;

const mocks = vi.hoisted(() => ({
  connectionHandlers: [] as ((socket: unknown) => void)[],
  findParticipant: vi.fn(),
}));

vi.mock("#socket/socket.server.js", () => ({
  getIO: () => ({
    on: (_event: string, handler: (socket: unknown) => void) => {
      mocks.connectionHandlers.push(handler);
    },
  }),
}));
vi.mock("#events/event-bus.consumer.js", () => ({ subscribeToDomainEvent: vi.fn() }));
vi.mock("#events/event-bus.js", () => ({ DomainEvents: {} }));
vi.mock("#socket/socket.presence.js", () => ({ isUserOnline: vi.fn() }));
vi.mock("#modules/chat/messages/message.utils.js", () => ({}));
vi.mock("#modules/platform-settings/platform-settings.registry.js", () => ({
  PLATFORM_SETTING_REGISTRY: new Proxy({}, { get: () => ({ maximum: 20 }) }),
}));
vi.mock("#lib/winston.utils.js", () => ({ default: { error: vi.fn(), warn: vi.fn() } }));
vi.mock("#redis/redis.utils.js", () => ({ describeError: String }));
vi.mock("#modules/notifications/notification.service.js", () => ({ notificationService: {} }));
vi.mock("#modules/chat/conversations/conversation.repository.js", () => ({
  conversationRepository: { findParticipant: mocks.findParticipant },
}));
vi.mock("#modules/creator-looks/creator-look.repository.js", () => ({
  creatorLookRepository: {},
}));
vi.mock("#modules/creator-looks/creator-look.service.js", () => ({ creatorLookService: {} }));
vi.mock("#modules/leaderboard/leaderboard.service.js", () => ({ leaderboardService: {} }));
vi.mock("#modules/creator-leaderboard/creator-leaderboard.service.js", () => ({
  creatorLeaderboardService: {},
}));

const { registerConversationSocketHandlers } =
  await import("#modules/chat/conversations/conversation.socket.js");
const { registerCreatorLeaderboardSocketHandlers } =
  await import("#modules/creator-leaderboard/creator-leaderboard.socket.js");
const { registerCreatorLookSocketHandlers } =
  await import("#modules/creator-looks/creator-look.socket.js");
const { registerLeaderboardSocketHandlers } =
  await import("#modules/leaderboard/leaderboard.socket.js");

const LOOK_ID = "3c2b1a09-8f7e-4d6c-9b5a-4f3e2d1c0b9a";
const CONVERSATION_ID = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c0d";

const SUBSCRIPTION_EVENTS = [
  "comments:subscribe",
  "comments:unsubscribe",
  "conversation:subscribe",
  "conversation:unsubscribe",
  "leaderboard:subscribe",
  "leaderboard:unsubscribe",
  "creator-leaderboard:subscribe",
  "creator-leaderboard:unsubscribe",
];

const UNUSABLE_PAYLOADS = [undefined, null, "text", 42, [], {}];

const connectSocket = () => {
  const listeners = new Map<string, Listener>();
  const socket = {
    data: { auth: { userId: "user-1" } },
    rooms: new Set<string>(),
    on: (event: string, listener: Listener) => listeners.set(event, listener),
    join: vi.fn(),
    leave: vi.fn(),
    emit: vi.fn(),
  };
  for (const handler of mocks.connectionHandlers) handler(socket);
  const send = async (event: string, payload?: unknown) => {
    await listeners.get(event)?.(payload);
  };
  return { socket, send };
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.connectionHandlers.length = 0;
  mocks.findParticipant.mockResolvedValue({ id: "participant-1" });
  registerConversationSocketHandlers();
  registerCreatorLeaderboardSocketHandlers();
  registerCreatorLookSocketHandlers();
  registerLeaderboardSocketHandlers();
});

describe("client subscription events", () => {
  it.each(SUBSCRIPTION_EVENTS)("%s ignores a missing or non-object payload", async (event) => {
    const { socket, send } = connectSocket();

    for (const payload of UNUSABLE_PAYLOADS) {
      await expect(send(event, payload)).resolves.toBeUndefined();
    }

    expect(socket.join).not.toHaveBeenCalled();
    expect(socket.leave).not.toHaveBeenCalled();
  });

  it("refuses room ids that are not UUIDs", async () => {
    const { socket, send } = connectSocket();

    await send("comments:subscribe", { lookId: "not-a-uuid" });
    await send("conversation:subscribe", { conversationId: "not-a-uuid" });

    expect(socket.join).not.toHaveBeenCalled();
    expect(mocks.findParticipant).not.toHaveBeenCalled();
  });

  it("joins the rooms for well-formed subscriptions", async () => {
    const { socket, send } = connectSocket();

    await send("comments:subscribe", { lookId: LOOK_ID });
    await send("conversation:subscribe", { conversationId: CONVERSATION_ID });

    expect(socket.join).toHaveBeenCalledWith(`comments:${LOOK_ID}`);
    expect(socket.join).toHaveBeenCalledWith(`conversation:${CONVERSATION_ID}`);
  });
});
