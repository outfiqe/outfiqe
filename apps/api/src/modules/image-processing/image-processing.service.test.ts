import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  readTempFile,
  deleteTempFile,
  findUploaderProfile,
  createAsset,
  enqueueJob,
  warnLog,
  computeHash,
  findExisting,
} = vi.hoisted(() => ({
  readTempFile: vi.fn<(key: string) => Promise<Buffer>>(),
  deleteTempFile: vi.fn<(key: string) => Promise<void>>(),
  findUploaderProfile: vi.fn(),
  createAsset: vi.fn(),
  enqueueJob: vi.fn(),
  warnLog: vi.fn(),
  computeHash: vi.fn<(imageBuffer: Buffer) => Promise<bigint>>(),
  findExisting: vi.fn(),
}));

vi.mock("./image-processing.storage.js", () => ({
  imageTempStorageAdapter: { get: readTempFile, delete: deleteTempFile },
  imageOutputStorageAdapter: { getSignedUrl: vi.fn() },
}));
vi.mock("./image-processing.repository.js", () => ({
  imageProcessingRepository: {
    findUploaderProfile,
    create: createAsset,
    findByOwnerAndChecksum: findExisting,
  },
  prismaImageAssetRepository: {},
}));
vi.mock("./image-processing.perceptual-hash.js", () => ({ computePerceptualHash: computeHash }));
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
  findExisting.mockResolvedValue(null);
  findUploaderProfile.mockResolvedValue({
    role: "CUSTOMER",
    isCreator: false,
    creatorStatus: "NONE",
  });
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

describe("imageProcessingService.submitUploadForOwner perceptual hash", () => {
  const storedAsset = {
    id: "asset-1",
    status: "pending",
    encodedVariants: null,
    thumbnailStorageKey: null,
    lqip: null,
    errorMessage: null,
    sourceUrl: null,
  };

  const readablePng = () =>
    sharp({ create: { width: 16, height: 16, channels: 3, background: "#808080" } })
      .png()
      .toBuffer();

  it("stores the computed hash on the new asset", async () => {
    const perceptualHash = 1234n;
    readTempFile.mockResolvedValue(await readablePng());
    computeHash.mockResolvedValue(perceptualHash);
    createAsset.mockResolvedValue(storedAsset);

    await submitTempUpload();

    expect(createAsset).toHaveBeenCalledWith(expect.objectContaining({ perceptualHash }));
  });

  it("still accepts the upload and logs when the hash cannot be computed", async () => {
    readTempFile.mockResolvedValue(await readablePng());
    computeHash.mockRejectedValue(new Error("sharp exploded"));
    createAsset.mockResolvedValue(storedAsset);

    await submitTempUpload();

    expect(createAsset).toHaveBeenCalledWith(expect.objectContaining({ perceptualHash: null }));
    expect(enqueueJob).toHaveBeenCalledOnce();
    expect(warnLog).toHaveBeenCalledWith(expect.stringContaining("sharp exploded"));
  });
});
