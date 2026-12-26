import type { PickupShelf } from "../api/hubOperationsSchemas";

const ONE_BAG = 1;

export const describeShelfInstruction = ({
  isInUse,
  isBagWaitingToPack,
  spotNumber,
  bagsAtHub,
  bagsExpected,
}: PickupShelf): string | null => {
  if (!isInUse) return null;
  if (!isBagWaitingToPack) {
    return "Nothing in this bag is left to pack. Keep it off the order shelves.";
  }
  if (spotNumber === null) {
    return "No shelf spot is free. Keep this bag with the order's other bags.";
  }

  const placement = `Put it on shelf ${spotNumber}.`;
  if (bagsExpected === ONE_BAG) {
    return `${placement} There are no other bags to wait for. Ready to inspect and pack.`;
  }
  if (bagsAtHub < bagsExpected) {
    const verb = bagsAtHub === ONE_BAG ? "is" : "are";
    return `${placement} ${bagsAtHub} of ${bagsExpected} bags ${verb} here.`;
  }
  return `${placement} All ${bagsExpected} bags are here. Ready to inspect and pack.`;
};
