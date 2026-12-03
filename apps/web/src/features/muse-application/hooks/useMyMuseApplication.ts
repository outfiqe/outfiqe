"use client";

import { useQuery } from "@tanstack/react-query";

import { museApplicationApi } from "../api/museApplicationApi";
import { MUSE_APPLICATION_QUERY_KEY } from "../constants/museApplication.constants";

export const useMyMuseApplication = () =>
  useQuery({
    queryKey: MUSE_APPLICATION_QUERY_KEY,
    queryFn: museApplicationApi.getMine,
  });
