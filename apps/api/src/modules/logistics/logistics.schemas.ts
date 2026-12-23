import { isCrockfordCode, normalizeTypedCode } from "@outfiqe/utils";
import { z } from "zod";

export const typedCodeSchema = (expectedLength: number, message: string) =>
  z
    .string()
    .transform(normalizeTypedCode)
    .refine((code) => isCrockfordCode(code, expectedLength), message);
