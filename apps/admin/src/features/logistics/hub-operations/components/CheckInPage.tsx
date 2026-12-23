import { QR_CAMERA_START_MODE, QrScanner } from "@outfiqe/components";
import { Button, Input, Label, Skeleton } from "@outfiqe/design-system";
import { useId } from "react";

import { HubPicker } from "../../components/HubPicker";
import { NoOpenHubsNotice } from "../../components/NoOpenHubsNotice";
import { useSelectedHub } from "../../hooks/useSelectedHub";
import { useBagCheckIn } from "../hooks/useBagCheckIn";
import { ScanLog } from "./ScanLog";
import { ShelfNotice } from "./ShelfNotice";

const MIN_COUNTED_UNITS = 0;

export const CheckInPage = () => {
  const { openHubs, selectedHub, selectHub, isLoadingHubs, hasHubsError, retryHubs } =
    useSelectedHub();
  const {
    countedUnits,
    setCountedUnits,
    hasCount,
    pickupCodeInProgress,
    scanHint,
    scanLog,
    shelfNotice,
    clearShelfNotice,
    isCheckingIn,
    acceptScannedCode,
    startBagAgain,
  } = useBagCheckIn(selectedHub?.id ?? null);
  const countedUnitsInputId = useId();
  const isBagInProgress = pickupCodeInProgress !== null;

  const switchHub = (hubId: string) => {
    startBagAgain();
    clearShelfNotice();
    selectHub(hubId);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Check in bags</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Count the units in each bag riders bring in, scan its pickup code, then stick a new
          sticker on the bag and scan it.
        </p>
      </div>

      {isLoadingHubs && <Skeleton className="h-16 w-full max-w-xs rounded-xl" />}
      {!isLoadingHubs && !selectedHub && (
        <NoOpenHubsNotice hasHubsError={hasHubsError} onRetry={retryHubs} />
      )}
      {selectedHub && (
        <>
          <HubPicker openHubs={openHubs} selectedHubId={selectedHub.id} onSelectHub={switchHub} />
          <div className="max-w-xs">
            <Label htmlFor={countedUnitsInputId}>Units in this bag</Label>
            <Input
              id={countedUnitsInputId}
              type="number"
              inputMode="numeric"
              min={MIN_COUNTED_UNITS}
              value={countedUnits}
              disabled={isBagInProgress}
              onChange={(event) => setCountedUnits(event.target.value)}
            />
          </div>
          {!hasCount && (
            <p className="text-sm text-muted-foreground" role="status">
              Enter how many units are in the bag to start scanning.
            </p>
          )}

          <section aria-labelledby="check-in-scan-heading" className="max-w-md space-y-3">
            <ShelfNotice notice={shelfNotice} />
            <h2 id="check-in-scan-heading" className="font-semibold text-foreground">
              {isBagInProgress ? "Stick a new sticker on the bag and scan it" : "Scan the bag"}
            </h2>
            {isBagInProgress && (
              <p className="text-sm text-muted-foreground" role="status">
                Pickup <span className="font-mono text-foreground">{pickupCodeInProgress}</span> in
                progress. If the bag already has a sticker, scan that one.
              </p>
            )}
            <QrScanner
              onCode={acceptScannedCode}
              typedCodeLabel={isBagInProgress ? "Sticker code" : "Pickup or sticker code"}
              isPaused={isCheckingIn || !hasCount}
              cameraStartMode={QR_CAMERA_START_MODE.ON_REQUEST}
            />
            {scanHint && (
              <p className="text-sm font-medium text-destructive" role="alert">
                {scanHint}
              </p>
            )}
            {isBagInProgress && (
              <Button variant="ghost" onClick={startBagAgain} disabled={isCheckingIn}>
                Start this bag again
              </Button>
            )}
          </section>
          <ScanLog entries={scanLog} emptyMessage="No bags checked in yet." />
        </>
      )}
    </div>
  );
};
