import type { PickupShelf } from "../api/hubOperationsSchemas";

const NO_BAGS = 0;
const ONE_BAG = 1;

export const describeShelfInstruction = ({
  isInUse,
  spotNumber,
  bagsAtHub,
  bagsExpected,
}: PickupShelf): string | null => {
  if (!isInUse || bagsAtHub === NO_BAGS) return null;
  if (spotNumber === null) {
    return "No shelf spot is free. Keep this bag with the order's other bags.";
  }

  const placement = `Put it on shelf ${spotNumber}.`;
  if (bagsExpected === ONE_BAG) {
    return `${placement} This is the order's only bag. Ready to inspect and pack.`;
  }
  if (bagsAtHub < bagsExpected) {
    const verb = bagsAtHub === ONE_BAG ? "is" : "are";
    return `${placement} ${bagsAtHub} of ${bagsExpected} bags ${verb} here.`;
  }
  return `${placement} All ${bagsExpected} bags are here. Ready to inspect and pack.`;
};
