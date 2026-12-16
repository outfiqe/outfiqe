export type AfterCommitEffect = () => Promise<void>;

export const NO_AFTER_COMMIT_EFFECT: AfterCommitEffect = async () => {};
