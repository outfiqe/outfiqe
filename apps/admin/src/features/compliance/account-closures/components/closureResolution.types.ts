import type { AdminAccountClosureRequestView } from "@outfiqe/types";

export type ClosureAction = "complete" | "cancel" | "issueLink" | "revokeLink";

export type Resolution = { kind: ClosureAction; request: AdminAccountClosureRequestView };
