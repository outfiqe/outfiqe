import { describe, expect, it } from "vitest";

import { isPushServiceEndpoint } from "./push.utils.js";

describe("isPushServiceEndpoint", () => {
  it.each([
    "https://fcm.googleapis.com/fcm/send/abc:APA91b-def_ghi",
    "https://fcm.googleapis.com/wp/abc",
    "https://jmt17.google.com/fcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/gAAAA",
    "https://web.push.apple.com/QGp-abc",
    "https://wns2-bl2p.notify.windows.com/w/?token=BQYAAAD%2bxyz",
  ])("accepts the browser push endpoint %s", (endpoint) => {
    expect(isPushServiceEndpoint(endpoint)).toBe(true);
  });

  it.each([
    ["plain http", "http://fcm.googleapis.com/fcm/send/abc"],
    ["an unknown host", "https://push.example.com/abc"],
    ["a lookalike of an exact host", "https://evil-fcm.googleapis.com/fcm/send/abc"],
    ["another host on the same domain", "https://storage.googleapis.com/abc"],
    ["a subdomain of an exact host", "https://a.fcm.googleapis.com/abc"],
    ["a lookalike of a suffix", "https://evilpush.apple.com/abc"],
    ["a suffix used as a prefix", "https://web.push.apple.com.example.com/abc"],
    ["the bare suffix domain", "https://push.apple.com/abc"],
    ["credentials before the host", "https://user@fcm.googleapis.com/abc"],
    ["a known host used as credentials", "https://fcm.googleapis.com@example.com/abc"],
    ["a custom port", "https://fcm.googleapis.com:8443/abc"],
    ["a separator inside the hostname", "https://example.com;.push.apple.com/abc"],
    ["a backslash after another host", "https://example.com\\.push.apple.com/abc"],
    ["an ip address", "https://127.0.0.1/abc"],
    ["text that is not a url", "not-a-url"],
  ])("rejects %s", (_case, endpoint) => {
    expect(isPushServiceEndpoint(endpoint)).toBe(false);
  });
});
