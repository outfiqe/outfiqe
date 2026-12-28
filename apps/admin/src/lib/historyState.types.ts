declare module "@tanstack/react-router" {
  interface HistoryState {
    recordSearch?: string;
    openedFromPath?: string;
  }
}

export {};
