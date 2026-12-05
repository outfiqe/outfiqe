"use client";

import { useQuery } from "@tanstack/react-query";

import { policiesApi } from "../api/policiesApi";
import { policyQueryKeys } from "../constants/policyQueryKeys";

export const useCurrentPolicies = () =>
  useQuery({ queryKey: policyQueryKeys.current, queryFn: policiesApi.listCurrent });
