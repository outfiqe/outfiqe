import type { ConversationMemberRole } from "#generated/prisma/enums.js";
import { toShownPerson } from "#lib/person-visibility.utils.js";

import type { ChatPersonRow } from "../conversations/conversation.utils.js";
import type { ConversationMemberView } from "./group.types.js";

export const toConversationMemberView = ({
  role,
  joinedAt,
  user,
}: {
  role: ConversationMemberRole;
  joinedAt: Date;
  user: ChatPersonRow;
}): ConversationMemberView => ({
  ...toShownPerson(user),
  role,
  joinedAt: joinedAt.toISOString(),
});
