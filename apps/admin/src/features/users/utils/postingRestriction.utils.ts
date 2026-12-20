export const isPostingRestricted = (
  postingRestrictedUntil: string | null,
  now: Date = new Date(),
): postingRestrictedUntil is string =>
  postingRestrictedUntil !== null && new Date(postingRestrictedUntil) > now;
