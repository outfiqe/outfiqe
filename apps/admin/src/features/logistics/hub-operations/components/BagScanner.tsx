import { QR_CAMERA_START_MODE, QrScanner } from "@outfiqe/components";
import { useState } from "react";

import { BAG_CODE_KIND, readBagCode } from "../utils/bagCode.utils";

type BagScannerProps = { onBagCode: (bagCode: string) => void };

export const BagScanner = ({ onBagCode }: BagScannerProps) => {
  const [scanHint, setScanHint] = useState<string | null>(null);

  const acceptScannedCode = (rawCode: string) => {
    const { code, kind } = readBagCode(rawCode);
    if (kind === BAG_CODE_KIND.UNKNOWN) {
      setScanHint("That isn't an Outfiqe sticker or pickup code. Try again.");
      return;
    }
    setScanHint(null);
    onBagCode(code);
  };

  return (
    <section aria-labelledby="bag-scanner-heading" className="max-w-md space-y-3">
      <h2 id="bag-scanner-heading" className="font-semibold text-foreground">
        Find a bag
      </h2>
      <QrScanner
        onCode={acceptScannedCode}
        typedCodeLabel="Scan a bag: sticker or pickup code"
        cameraStartMode={QR_CAMERA_START_MODE.ON_REQUEST}
      />
      {scanHint && (
        <p className="text-sm font-medium text-destructive" role="alert">
          {scanHint}
        </p>
      )}
    </section>
  );
};
