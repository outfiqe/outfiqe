import type * as DesignSystem from "@outfiqe/design-system";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PENDING_SCAN_STATE } from "../constants/pendingScans";
import type * as PendingScansContextModule from "../context/PendingScansContext";
import { SCAN_OUTCOME, usePendingScans } from "../context/PendingScansContext";
import { CollectScanFlow } from "./CollectScanFlow";

vi.mock("@outfiqe/components", () => ({
  QrScanner: ({
    onCode,
    typedCodeLabel,
  }: {
    onCode: (code: string) => void;
    typedCodeLabel: string;
  }) => (
    <div>
      <p>{typedCodeLabel}</p>
      <button type="button" onClick={() => onCode("7k2m-9qab")}>
        Scan pickup slip
      </button>
      <button type="button" onClick={() => onCode("ABCDEFGHJK")}>
        Scan sticker
      </button>
    </div>
  ),
}));

vi.mock("@outfiqe/design-system", async (importOriginal) => ({
  ...(await importOriginal<typeof DesignSystem>()),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("../context/PendingScansContext", async (importOriginal) => ({
  ...(await importOriginal<typeof PendingScansContextModule>()),
  usePendingScans: vi.fn(),
}));

const queueCollectScan = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  queueCollectScan.mockResolvedValue({ kind: SCAN_OUTCOME.COLLECTED });
  vi.mocked(usePendingScans).mockReturnValue({
    pendingScans: [],
    queueCollectScan,
    retryPendingScan: vi.fn(),
    discardPendingScan: vi.fn(),
  });
});

const savedScan = {
  scanId: "scan-1",
  taskId: "task-1",
  pickupCode: "7K2M9QAB",
  scannedAt: "2026-10-17T05:20:00.000Z",
  state: PENDING_SCAN_STATE.WAITING,
  errorMessage: null,
};

describe("CollectScanFlow", () => {
  it("sends the bag after a single scan of the pickup slip", async () => {
    render(<CollectScanFlow taskId="task-1" />);

    expect(screen.getByText("Or type the pickup code")).toBeInTheDocument();
    expect(screen.getByText(/the bag itself must carry the slip/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Scan pickup slip" }));

    await waitFor(() =>
      expect(queueCollectScan).toHaveBeenCalledWith({
        taskId: "task-1",
        pickupCode: "7K2M9QAB",
      }),
    );
    expect(queueCollectScan).toHaveBeenCalledTimes(1);
  });

  it("tells the rider the hub adds the sticker when one is scanned", () => {
    render(<CollectScanFlow taskId="task-1" />);

    fireEvent.click(screen.getByRole("button", { name: "Scan sticker" }));

    expect(screen.getByRole("alert")).toHaveTextContent("The hub adds the sticker.");
    expect(queueCollectScan).not.toHaveBeenCalled();
  });

  it("won't send a bag again while its first scan is still saved on the phone", () => {
    vi.mocked(usePendingScans).mockReturnValue({
      pendingScans: [savedScan],
      queueCollectScan,
      retryPendingScan: vi.fn(),
      discardPendingScan: vi.fn(),
    });
    render(<CollectScanFlow taskId="task-1" />);

    fireEvent.click(screen.getByRole("button", { name: "Scan pickup slip" }));

    expect(screen.getByRole("alert")).toHaveTextContent("already saved on this phone");
    expect(queueCollectScan).not.toHaveBeenCalled();
  });
});
