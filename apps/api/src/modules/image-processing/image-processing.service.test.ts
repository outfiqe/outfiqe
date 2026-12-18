import { beforeEach, describe, expect, it, vi } from "vitest";

const { readTempFile, deleteTempFile, findUploaderProfile, createAsset, enqueueJob, warnLog } =
  vi.hoisted(() => ({
    readTempFile: vi.fn<(key: string) => Promise<Buffer>>(),
    deleteTempFile: vi.fn<(key: string) => Promise<void>>(),
    findUploaderProfile: vi.fn(),
    createAsset: vi.fn(),
    enqueueJob: vi.fn(),
    warnLog: vi.fn(),
  }));

vi.mock("./image-processing.storage.js", () => ({
  imageTempStorageAdapter: { get: readTempFile, delete: deleteTempFile },
  imageOutputStorageAdapter: { getSignedUrl: vi.fn() },
}));
vi.mock("./image-processing.repository.js", () => ({
  imageProcessingRepository: { findUploaderProfile, create: createAsset },
  prismaImageAssetRepository: {},
}));
vi.mock("./image-processing.queue.js", () => ({ enqueueImageProcessingJob: enqueueJob }));
vi.mock("#lib/winston.utils.js", () => ({ default: { warn: warnLog } }));

const { imageProcessingService } = await import("./image-processing.service.js");

const TEMP_STORAGE_KEY = "upload.png";

const submitTempUpload = () =>
  imageProcessingService.submitUploadForOwner({
    ownerId: "owner-1",
    tempStorageKey: TEMP_STORAGE_KEY,
    qualityTier: "standard",
  });

beforeEach(() => {
  vi.clearAllMocks();
  readTempFile.mockResolvedValue(Buffer.from("<svg></svg>"));
  deleteTempFile.mockResolvedValue();
});

describe("imageProcessingService.submitUploadForOwner with a rejected upload", () => {
  it("deletes the temp file and creates nothing", async () => {
    await expect(submitTempUpload()).rejects.toMatchObject({ code: "INVALID_FILE" });

    expect(deleteTempFile).toHaveBeenCalledWith(TEMP_STORAGE_KEY);
    expect(createAsset).not.toHaveBeenCalled();
    expect(enqueueJob).not.toHaveBeenCalled();
  });

  it("keeps the original error when the temp file cannot be deleted", async () => {
    deleteTempFile.mockRejectedValue(new Error("disk unavailable"));

    await expect(submitTempUpload()).rejects.toMatchObject({ code: "INVALID_FILE" });

    expect(warnLog).toHaveBeenCalledWith(expect.stringContaining("disk unavailable"));
  });
});
