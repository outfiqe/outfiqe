import { describe, expect, it } from "vitest";

import { MUSE_STYLE_INTEREST_VALUES, normalizeMuseSocialProfile } from "./index";

describe("normalizeMuseSocialProfile for Instagram", () => {
  it("normalizes a bare handle with a leading at sign", () => {
    expect(normalizeMuseSocialProfile("INSTAGRAM", "@Sita.Style")).toEqual({
      handle: "sita.style",
      profileUrl: "https://www.instagram.com/sita.style/",
    });
  });

  it("normalizes a full profile URL with tracking params", () => {
    expect(
      normalizeMuseSocialProfile("INSTAGRAM", "https://www.instagram.com/Sita.Style/?igsh=abc"),
    ).toEqual({ handle: "sita.style", profileUrl: "https://www.instagram.com/sita.style/" });
  });

  it("rejects a post URL", () => {
    expect(normalizeMuseSocialProfile("INSTAGRAM", "https://instagram.com/p/Cxyz123/")).toBeNull();
  });

  it("rejects a URL on another host", () => {
    expect(normalizeMuseSocialProfile("INSTAGRAM", "https://tiktok.com/sita")).toBeNull();
  });

  it("rejects a plain http URL", () => {
    expect(normalizeMuseSocialProfile("INSTAGRAM", "http://instagram.com/sita")).toBeNull();
  });

  it("rejects credentials in the URL", () => {
    expect(
      normalizeMuseSocialProfile("INSTAGRAM", "https://user:pass@instagram.com/sita"),
    ).toBeNull();
  });

  it("rejects handles with illegal characters", () => {
    expect(normalizeMuseSocialProfile("INSTAGRAM", "sita style!")).toBeNull();
  });

  it("rejects empty input", () => {
    expect(normalizeMuseSocialProfile("INSTAGRAM", "   ")).toBeNull();
  });
});

describe("normalizeMuseSocialProfile for Facebook", () => {
  it("accepts a vanity URL on fb.com", () => {
    expect(normalizeMuseSocialProfile("FACEBOOK", "https://fb.com/Sita.Rana")).toEqual({
      handle: "sita.rana",
      profileUrl: "https://www.facebook.com/sita.rana",
    });
  });

  it("accepts a numeric profile.php URL", () => {
    expect(
      normalizeMuseSocialProfile("FACEBOOK", "https://m.facebook.com/profile.php?id=1000123456"),
    ).toEqual({
      handle: "id:1000123456",
      profileUrl: "https://www.facebook.com/profile.php?id=1000123456",
    });
  });

  it("rejects a profile.php URL without a numeric id", () => {
    expect(
      normalizeMuseSocialProfile("FACEBOOK", "https://facebook.com/profile.php?id=abc"),
    ).toBeNull();
  });
});

describe("normalizeMuseSocialProfile for YouTube", () => {
  it("accepts an at-handle URL", () => {
    expect(normalizeMuseSocialProfile("YOUTUBE", "https://www.youtube.com/@SitaStyle")).toEqual({
      handle: "sitastyle",
      profileUrl: "https://www.youtube.com/@sitastyle",
    });
  });

  it("accepts a channel id URL and keeps the id casing in the URL", () => {
    const channelId = "UCabcdefghijklmnopqrstuv";
    expect(
      normalizeMuseSocialProfile("YOUTUBE", `https://youtube.com/channel/${channelId}`),
    ).toEqual({
      handle: `channel:${channelId.toLowerCase()}`,
      profileUrl: `https://www.youtube.com/channel/${channelId}`,
    });
  });

  it("rejects a watch URL", () => {
    expect(normalizeMuseSocialProfile("YOUTUBE", "https://youtube.com/watch?v=abc")).toBeNull();
  });

  it("rejects a channel URL with a malformed id", () => {
    expect(normalizeMuseSocialProfile("YOUTUBE", "https://youtube.com/channel/short")).toBeNull();
  });
});

describe("normalizeMuseSocialProfile for TikTok", () => {
  it("accepts an at-handle URL", () => {
    expect(normalizeMuseSocialProfile("TIKTOK", "https://www.tiktok.com/@Sita_Style")).toEqual({
      handle: "sita_style",
      profileUrl: "https://www.tiktok.com/@sita_style",
    });
  });

  it("rejects a URL without the at prefix", () => {
    expect(normalizeMuseSocialProfile("TIKTOK", "https://tiktok.com/sita")).toBeNull();
  });

  it("accepts a bare handle", () => {
    expect(normalizeMuseSocialProfile("TIKTOK", "sita_style")?.handle).toBe("sita_style");
  });
});

describe("normalizeMuseSocialProfile for other platforms", () => {
  it("normalizes host and path into the handle", () => {
    expect(normalizeMuseSocialProfile("OTHER", "https://Blog.Example.com/Sita/?ref=1#top")).toEqual(
      {
        handle: "blog.example.com/sita",
        profileUrl: "https://blog.example.com/Sita",
      },
    );
  });

  it("rejects a bare handle", () => {
    expect(normalizeMuseSocialProfile("OTHER", "sitastyle")).toBeNull();
  });

  it("rejects http URLs", () => {
    expect(normalizeMuseSocialProfile("OTHER", "http://example.com/sita")).toBeNull();
  });

  it("rejects localhost", () => {
    expect(normalizeMuseSocialProfile("OTHER", "https://localhost/sita")).toBeNull();
  });

  it("rejects internal host suffixes", () => {
    expect(normalizeMuseSocialProfile("OTHER", "https://printer.local/sita")).toBeNull();
  });

  it("rejects IPv4 literals", () => {
    expect(normalizeMuseSocialProfile("OTHER", "https://192.168.1.10/sita")).toBeNull();
  });

  it("rejects IPv6 literals", () => {
    expect(normalizeMuseSocialProfile("OTHER", "https://[::1]/sita")).toBeNull();
  });

  it("rejects credentials in the URL", () => {
    expect(normalizeMuseSocialProfile("OTHER", "https://user:pass@example.com/sita")).toBeNull();
  });

  it("rejects custom ports", () => {
    expect(normalizeMuseSocialProfile("OTHER", "https://example.com:8443/sita")).toBeNull();
  });

  it("rejects a handle longer than the maximum", () => {
    const longPath = "a".repeat(220);
    expect(normalizeMuseSocialProfile("OTHER", `https://example.com/${longPath}`)).toBeNull();
  });

  it("rejects input that is not a URL at all", () => {
    expect(normalizeMuseSocialProfile("OTHER", "https://")).toBeNull();
  });
});

describe("MUSE_STYLE_INTEREST_VALUES", () => {
  it("lists every style interest value once", () => {
    expect(new Set(MUSE_STYLE_INTEREST_VALUES).size).toBe(MUSE_STYLE_INTEREST_VALUES.length);
  });
});
