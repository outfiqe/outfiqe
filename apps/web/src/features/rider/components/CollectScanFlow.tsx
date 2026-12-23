"use client";

import { QrScanner } from "@outfiqe/components";
import { toast } from "@outfiqe/design-system";
import {
  BAG_TAG_CODE_LENGTH,
  isCrockfordCode,
  normalizeTypedCode,
  PICKUP_CODE_LENGTH,
} from "@outfiqe/utils";
import { useState } from "react";

import { PENDING_SCAN_STATE } from "../constants/pendingScans";
import { SCAN_OUTCOME, usePendingScans } from "../context/PendingScansContext";

type CollectScanFlowProps = { taskId: string };

export const CollectScanFlow = ({ taskId }: CollectScanFlowProps) => {
  const { queueCollectScan, pendingScans } = usePendingScans();
  const [isSending, setIsSending] = useState(false);
  const [scanHint, setScanHint] = useState<string | null>(null);

  const isSavedOnPhone = (code: string) =>
    pendingScans.some(
      (pendingScan) =>
        pendingScan.taskId === taskId &&
        pendingScan.pickupCode === code &&
        pendingScan.state === PENDING_SCAN_STATE.WAITING,
    );

  const sendCollectScan = async (pickupCode: string) => {
    setIsSending(true);
    const outcome = await queueCollectScan({ taskId, pickupCode });
    setIsSending(false);
    if (outcome.kind === SCAN_OUTCOME.COLLECTED) toast.success("Bag collected.");
    if (outcome.kind === SCAN_OUTCOME.SAVED_OFFLINE) {
      toast.success("No signal. Scan saved on this phone and will send later.");
    }
    if (outcome.kind === SCAN_OUTCOME.REFUSED) toast.error(outcome.message);
  };

  const acceptScannedCode = (rawCode: string) => {
    const code = normalizeTypedCode(rawCode);
    if (isCrockfordCode(code, BAG_TAG_CODE_LENGTH)) {
      setScanHint("That's a bag sticker. Scan the brand's pickup slip. The hub adds the sticker.");
      return;
    }
    if (!isCrockfordCode(code, PICKUP_CODE_LENGTH)) {
      setScanHint("That isn't an Outfiqe pickup code. Try again.");
      return;
    }
    if (isSavedOnPhone(code)) {
      setScanHint(
        "This bag is already saved on this phone. It sends when you have signal, so don't scan it again.",
      );
      return;
    }
    setScanHint(null);
    void sendCollectScan(code);
  };

  return (
    <section
      aria-labelledby="collect-scan-heading"
      className="rounded-2xl border border-border p-4"
    >
      <h2 id="collect-scan-heading" className="font-semibold text-foreground">
        Scan the pickup slip
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        The brand shows a QR code on their screen or printed slip. Either is fine to scan, but the
        bag itself must carry the slip or the written code.
      </p>

      <QrScanner
        className="mt-3"
        onCode={acceptScannedCode}
        isPaused={isSending}
        typedCodeLabel="Or type the pickup code"
      />

      {scanHint && (
        <p className="mt-2 text-sm font-medium text-destructive" role="alert">
          {scanHint}
        </p>
      )}
    </section>
  );
};
