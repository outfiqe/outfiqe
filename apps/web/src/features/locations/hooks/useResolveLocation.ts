"use client";

import { useMutation } from "@tanstack/react-query";

import { locationApi } from "../api/locationApi";

export const useResolveLocation = () =>
  useMutation({ mutationFn: (locationId: string) => locationApi.get(locationId) });
