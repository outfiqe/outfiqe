"use client";

import { useEffect, useState } from "react";

const TICK_MS = 1_000;
const COOLDOWN_STEP_SECONDS = 1;
const NO_COOLDOWN = 0;

export const useResendCooldown = () => {
  const [secondsLeft, setSecondsLeft] = useState(NO_COOLDOWN);
  const isCoolingDown = secondsLeft > NO_COOLDOWN;

  useEffect(() => {
    if (!isCoolingDown) return;
    const timer = setInterval(
      () => setSecondsLeft((current) => Math.max(current - COOLDOWN_STEP_SECONDS, NO_COOLDOWN)),
      TICK_MS,
    );
    return () => clearInterval(timer);
  }, [isCoolingDown]);

  return { secondsLeft, isCoolingDown, startCooldown: setSecondsLeft };
};
