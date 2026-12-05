type ConcurrencySlotLimits = { maxPerOwner: number; maxTotal: number };

export type ConcurrencySlotClaim =
  { isGranted: true; release: () => void } | { isGranted: false; fullScope: "owner" | "total" };

const NO_SLOTS_HELD = 0;
const ONE_SLOT = 1;

export const createConcurrencySlots = ({ maxPerOwner, maxTotal }: ConcurrencySlotLimits) => {
  const slotsHeldByOwner = new Map<string, number>();
  let totalHeldSlots = NO_SLOTS_HELD;

  const countHeldBy = (ownerId: string): number => slotsHeldByOwner.get(ownerId) ?? NO_SLOTS_HELD;

  const releaseSlotOf = (ownerId: string): void => {
    totalHeldSlots -= ONE_SLOT;
    const remainingSlots = countHeldBy(ownerId) - ONE_SLOT;
    if (remainingSlots === NO_SLOTS_HELD) slotsHeldByOwner.delete(ownerId);
    else slotsHeldByOwner.set(ownerId, remainingSlots);
  };

  return {
    claim(ownerId: string): ConcurrencySlotClaim {
      if (countHeldBy(ownerId) >= maxPerOwner) return { isGranted: false, fullScope: "owner" };
      if (totalHeldSlots >= maxTotal) return { isGranted: false, fullScope: "total" };

      totalHeldSlots += ONE_SLOT;
      slotsHeldByOwner.set(ownerId, countHeldBy(ownerId) + ONE_SLOT);

      let isReleased = false;
      return {
        isGranted: true,
        release: () => {
          if (isReleased) return;
          isReleased = true;
          releaseSlotOf(ownerId);
        },
      };
    },
  };
};
