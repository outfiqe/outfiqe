import "@testing-library/jest-dom/vitest";

import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

import { grantEveryPlatformPermission } from "./platformPermissionsMock";

vi.mock("@/features/auth/hooks/usePlatformPermissions", async () => {
  const { mockedUsePlatformPermissions } = await import("./platformPermissionsMock");
  return { usePlatformPermissions: mockedUsePlatformPermissions };
});

afterEach(cleanup);
afterEach(grantEveryPlatformPermission);

class ResizeObserverStub {
  constructor(_callback: ResizeObserverCallback) {}
  observe(_target: Element): void {}
  unobserve(_target: Element): void {}
  disconnect(): void {}
}

if (!globalThis.ResizeObserver) {
  globalThis.ResizeObserver = ResizeObserverStub;
}

function streamBlobContents(this: Blob): ReadableStream<Uint8Array<ArrayBuffer>> {
  const contents = this.arrayBuffer();
  return new ReadableStream({
    async start(controller) {
      controller.enqueue(new Uint8Array(await contents));
      controller.close();
    },
  });
}

if (!("stream" in Blob.prototype)) {
  Object.defineProperty(Blob.prototype, "stream", {
    configurable: true,
    value: streamBlobContents,
  });
}
