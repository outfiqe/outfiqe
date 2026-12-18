export const IMAGE_SIGNATURE_FORMAT = {
  JPEG: "jpeg",
  PNG: "png",
  WEBP: "webp",
  GIF: "gif",
  AVIF: "avif",
  HEIF: "heif",
} as const;

export type ImageSignatureFormat =
  (typeof IMAGE_SIGNATURE_FORMAT)[keyof typeof IMAGE_SIGNATURE_FORMAT];

const START_OF_FILE_OFFSET = 0;
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const GIF_SIGNATURES = [Buffer.from("GIF87a", "latin1"), Buffer.from("GIF89a", "latin1")];
const RIFF_SIGNATURE = Buffer.from("RIFF", "latin1");
const WEBP_SIGNATURE = Buffer.from("WEBP", "latin1");
const WEBP_SIGNATURE_OFFSET = 8;

const FTYP_BOX_TYPE = Buffer.from("ftyp", "latin1");
const FTYP_BOX_TYPE_OFFSET = 4;
const FTYP_MAJOR_BRAND_OFFSET = 8;
const FTYP_COMPATIBLE_BRANDS_OFFSET = 16;
const FTYP_BRAND_LENGTH = 4;
const MAX_FTYP_BOX_BYTES = 4096;
const AVIF_BRANDS: ReadonlySet<string> = new Set(["avif", "avis"]);
const HEIF_BRANDS: ReadonlySet<string> = new Set([
  "heic",
  "heix",
  "heim",
  "heis",
  "hevc",
  "hevx",
  "hevm",
  "hevs",
  "mif1",
  "msf1",
]);

const matchesSignatureAt = (buffer: Buffer, signature: Buffer, offset: number): boolean =>
  buffer.subarray(offset, offset + signature.length).equals(signature);

const readBrandAt = (buffer: Buffer, offset: number): string =>
  buffer.toString("latin1", offset, offset + FTYP_BRAND_LENGTH);

const readFtypBrands = (buffer: Buffer): string[] => {
  if (!matchesSignatureAt(buffer, FTYP_BOX_TYPE, FTYP_BOX_TYPE_OFFSET)) return [];

  const boxSize = buffer.readUInt32BE(START_OF_FILE_OFFSET);
  const isCompleteBox =
    boxSize >= FTYP_COMPATIBLE_BRANDS_OFFSET &&
    boxSize <= MAX_FTYP_BOX_BYTES &&
    boxSize <= buffer.length;
  if (!isCompleteBox) return [];

  const brands = [readBrandAt(buffer, FTYP_MAJOR_BRAND_OFFSET)];
  for (
    let brandOffset = FTYP_COMPATIBLE_BRANDS_OFFSET;
    brandOffset + FTYP_BRAND_LENGTH <= boxSize;
    brandOffset += FTYP_BRAND_LENGTH
  ) {
    brands.push(readBrandAt(buffer, brandOffset));
  }
  return brands;
};

const detectIsoMediaImageFormat = (buffer: Buffer): ImageSignatureFormat | null => {
  const brands = readFtypBrands(buffer);
  if (brands.some((brand) => AVIF_BRANDS.has(brand))) return IMAGE_SIGNATURE_FORMAT.AVIF;
  if (brands.some((brand) => HEIF_BRANDS.has(brand))) return IMAGE_SIGNATURE_FORMAT.HEIF;
  return null;
};

export const detectImageSignatureFormat = (buffer: Buffer): ImageSignatureFormat | null => {
  if (matchesSignatureAt(buffer, JPEG_SIGNATURE, START_OF_FILE_OFFSET)) {
    return IMAGE_SIGNATURE_FORMAT.JPEG;
  }
  if (matchesSignatureAt(buffer, PNG_SIGNATURE, START_OF_FILE_OFFSET)) {
    return IMAGE_SIGNATURE_FORMAT.PNG;
  }
  if (
    GIF_SIGNATURES.some((signature) => matchesSignatureAt(buffer, signature, START_OF_FILE_OFFSET))
  ) {
    return IMAGE_SIGNATURE_FORMAT.GIF;
  }
  if (
    matchesSignatureAt(buffer, RIFF_SIGNATURE, START_OF_FILE_OFFSET) &&
    matchesSignatureAt(buffer, WEBP_SIGNATURE, WEBP_SIGNATURE_OFFSET)
  ) {
    return IMAGE_SIGNATURE_FORMAT.WEBP;
  }
  return detectIsoMediaImageFormat(buffer);
};
