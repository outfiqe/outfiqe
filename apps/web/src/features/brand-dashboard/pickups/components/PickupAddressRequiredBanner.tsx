"use client";

import Link from "next/link";

import { PICKUP_ADDRESS_REQUIRED_MESSAGE } from "../constants/pickupLocationMessages";

export const PickupAddressRequiredBanner = () => (
  <div
    role="status"
    className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4"
  >
    <p className="text-sm text-foreground">{PICKUP_ADDRESS_REQUIRED_MESSAGE}</p>
    <Link
      href="/pickup-locations"
      className="cursor-pointer text-sm font-semibold text-primary-strong underline-offset-4 hover:underline"
    >
      Set up pickup location
    </Link>
  </div>
);
