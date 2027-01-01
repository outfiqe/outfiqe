"use client";

import { useSavedSizeStandards } from "@outfiqe/hooks";

import { sizeStandardsApi } from "../api/sizeStandardsApi";

export const useSizeStandards = () => useSavedSizeStandards(sizeStandardsApi);
