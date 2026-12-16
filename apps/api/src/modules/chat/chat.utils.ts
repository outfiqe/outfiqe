import { HTTP_STATUS } from "#constants/http.constants.js";
import { toShownPerson } from "#lib/person-visibility.utils.js";
import { AppError } from "#middlewares/error-handler.js";

import { type BlockedChatContact, ChatUnavailableReason } from "./chat.types.js";
import type { ChatPersonRow } from "./conversations/conversation.utils.js";

const CHAT_UNAVAILABLE_STATUS = HTTP_STATUS.FORBIDDEN;

const CHAT_UNAVAILABLE_MESSAGE: Record<ChatUnavailableReason, string> = {
  [ChatUnavailableReason.YOU_TURNED_OFF_THIS_PERSON]:
    "You've turned off chat with this person. Turn it back on from their chat to send a message.",
  [ChatUnavailableReason.YOUR_CHAT_DISABLED]:
    "Your chat is turned off. Turn chat on in Settings to send messages.",
  [ChatUnavailableReason.RECIPIENT_UNREACHABLE]: "This person isn't accepting messages right now.",
};

export const chatUnavailableError = (reason: ChatUnavailableReason): AppError =>
  new AppError("CHAT_UNAVAILABLE", CHAT_UNAVAILABLE_MESSAGE[reason], CHAT_UNAVAILABLE_STATUS);

type BlockedChatContactRow = {
  blockedId: string;
  createdAt: Date;
  blocked: ChatPersonRow;
};

export const toBlockedChatContact = (row: BlockedChatContactRow): BlockedChatContact => ({
  ...toShownPerson(row.blocked),
  blockedAt: row.createdAt,
});
