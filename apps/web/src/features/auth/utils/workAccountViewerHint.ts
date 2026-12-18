import { useSyncExternalStore } from "react";

export const WORK_ACCOUNT_VIEWER_HINT_KEY = "outfiqe-last-viewer-was-staff";
const HINT_ON = "1";

const subscribeToNothing = () => () => undefined;

export const rememberViewerIsWorkAccount = (isWorkAccount: boolean) => {
  try {
    if (isWorkAccount) localStorage.setItem(WORK_ACCOUNT_VIEWER_HINT_KEY, HINT_ON);
    else localStorage.removeItem(WORK_ACCOUNT_VIEWER_HINT_KEY);
  } catch {
    return;
  }
};

const readWorkAccountViewerHint = (): boolean => {
  try {
    return localStorage.getItem(WORK_ACCOUNT_VIEWER_HINT_KEY) === HINT_ON;
  } catch {
    return false;
  }
};

export const useWorkAccountViewerHint = (): boolean =>
  useSyncExternalStore(subscribeToNothing, readWorkAccountViewerHint, () => false);
