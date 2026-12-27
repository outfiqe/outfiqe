import { generateUuid } from "@outfiqe/utils";
import { useState } from "react";

import { getErrorMessage } from "@/lib/errorMessages";

import { MAX_SCAN_RESULTS_SHOWN } from "../constants/hubOperationLabels";
import { SCAN_OUTCOME, type ScanLogEntry, type ShelfNotice } from "../constants/scanOutcomes";
import { STICKER_REFUSAL_CODES } from "../constants/stickerRefusals";
import { BAG_CODE_KIND, readBagCode } from "../utils/bagCode.utils";
import { describeShelfInstruction } from "../utils/shelfInstruction.utils";
import { useCheckInPickup } from "./useCheckInPickup";

const MIN_COUNTED_UNITS = 0;

export const useBagCheckIn = (hubId: string | null) => {
  const checkInPickup = useCheckInPickup();
  const [countedUnits, setCountedUnits] = useState("");
  const [pickupCodeInProgress, setPickupCodeInProgress] = useState<string | null>(null);
  const [scanHint, setScanHint] = useState<string | null>(null);
  const [scanLog, setScanLog] = useState<ScanLogEntry[]>([]);
  const [shelfNotice, setShelfNotice] = useState<ShelfNotice | null>(null);
  const parsedCountedUnits = Number(countedUnits);
  const hasCount = countedUnits !== "" && parsedCountedUnits >= MIN_COUNTED_UNITS;

  const addToScanLog = (entry: Omit<ScanLogEntry, "id">) =>
    setScanLog((current) =>
      [{ ...entry, id: generateUuid() }, ...current].slice(0, MAX_SCAN_RESULTS_SHOWN),
    );

  const clearShelfNotice = () => setShelfNotice(null);

  const startBagAgain = () => {
    setPickupCodeInProgress(null);
    setScanHint(null);
  };

  const submitCheckIn = (scan: { code: string; bagTagCode?: string }) => {
    if (hubId === null) return;
    checkInPickup.mutate(
      { hubId, countedUnits: parsedCountedUnits, ...scan },
      {
        onSuccess: (checkIn) => {
          const {
            brandName,
            bagTagCode,
            expectedUnits,
            countedUnits: counted,
            hasCountMismatch,
            shelf,
          } = checkIn;
          const instruction = describeShelfInstruction(shelf);
          const shelfSummary =
            instruction && shelf.spotNumber !== null ? ` Shelf ${shelf.spotNumber}.` : "";
          setShelfNotice(
            instruction ? { brandName, spotNumber: shelf.spotNumber, instruction } : null,
          );
          const countSummary = hasCountMismatch
            ? `Counted ${counted} of ${expectedUnits} units. The difference has been recorded.`
            : `${expectedUnits} units, all there.`;
          addToScanLog({
            outcome: hasCountMismatch ? SCAN_OUTCOME.NEEDS_ATTENTION : SCAN_OUTCOME.DONE,
            title: `${brandName} checked in`,
            detail: `${countSummary} Sticker ${bagTagCode}.${shelfSummary}`,
          });
          setCountedUnits("");
          startBagAgain();
        },
        onError: (error) => {
          const message = getErrorMessage(error);
          addToScanLog({
            outcome: SCAN_OUTCOME.REFUSED,
            title: scan.bagTagCode ?? scan.code,
            detail: message,
          });
          if (STICKER_REFUSAL_CODES.has(error.code)) setScanHint(message);
          else startBagAgain();
        },
      },
    );
  };

  const acceptScannedCode = (rawCode: string) => {
    if (!hasCount || checkInPickup.isPending) return;
    const { code, kind } = readBagCode(rawCode);
    if (kind === BAG_CODE_KIND.UNKNOWN) {
      setScanHint("That isn't an Outfiqe sticker or pickup code. Try again.");
      return;
    }
    clearShelfNotice();
    if (pickupCodeInProgress === null) {
      setScanHint(null);
      if (kind === BAG_CODE_KIND.STICKER) submitCheckIn({ code });
      else setPickupCodeInProgress(code);
      return;
    }
    if (kind === BAG_CODE_KIND.PICKUP) {
      setScanHint("That's a pickup code. Scan the sticker you put on the bag.");
      return;
    }
    setScanHint(null);
    submitCheckIn({ code: pickupCodeInProgress, bagTagCode: code });
  };

  return {
    countedUnits,
    setCountedUnits,
    hasCount,
    pickupCodeInProgress,
    scanHint,
    scanLog,
    shelfNotice,
    clearShelfNotice,
    isCheckingIn: checkInPickup.isPending,
    acceptScannedCode,
    startBagAgain,
  };
};
