"use client";

import { useQuery } from "@tanstack/react-query";

import { museApplicationApi } from "../api/museApplicationApi";
import { MUSE_ELIGIBILITY_QUERY_KEY } from "../constants/museApplication.constants";

export const useMuseEligibility = () =>
  useQuery({
    queryKey: MUSE_ELIGIBILITY_QUERY_KEY,
    queryFn: museApplicationApi.getEligibility,
  });
