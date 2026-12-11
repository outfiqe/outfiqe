"use client";

import { useQuery } from "@tanstack/react-query";

import { businessDetailsApi } from "../api/businessDetailsApi";

export const useBusinessDetails = () =>
  useQuery({ queryKey: ["business-details"], queryFn: businessDetailsApi.read });
