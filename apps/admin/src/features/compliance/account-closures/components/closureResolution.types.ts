import type { AdminAccountClosureRequestView } from "@outfiqe/types";

export type ClosureAction = "complete" | "cancel";

export type Resolution = { kind: ClosureAction; request: AdminAccountClosureRequestView };
