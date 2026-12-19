import { beforeEach, describe, expect, it, vi } from "vitest";

const getCreatorProfileServerPublic = vi.fn();

vi.mock("@/features/creator-profile", () => ({
  CreatorProfile: () => null,
  CreatorProfilePageSkeleton: () => null,
  getCreatorProfileServerPublic: (...args: unknown[]) => getCreatorProfileServerPublic(...args),
}));
vi.mock("@/components/MobileTabBar", () => ({ MobileTabBar: () => null }));
vi.mock("@/components/SiteFooter", () => ({ SiteFooter: () => null }));
vi.mock("@/components/SiteHeader", () => ({ SiteHeader: () => null }));

const { generateMetadata } = await import("./page");

const aProfile = (isMuse: boolean) => ({
  userId: "user-1",
  name: "Mina Rai",
  handle: "mina",
  avatarUrl: null,
  isMuse,
  postsCount: 3,
  taggedPiecesCount: 0,
});

const requestMetadata = () => generateMetadata({ params: Promise.resolve({ handle: "mina" }) });

beforeEach(() => {
  getCreatorProfileServerPublic.mockReset();
});

describe("creator profile metadata", () => {
  it("keeps a muse profile indexable", async () => {
    getCreatorProfileServerPublic.mockResolvedValue(aProfile(true));

    const metadata = await requestMetadata();

    expect(metadata.robots).toEqual({ index: true, follow: true });
  });

  it("keeps a member profile out of search results but lets links be followed", async () => {
    getCreatorProfileServerPublic.mockResolvedValue(aProfile(false));

    const metadata = await requestMetadata();

    expect(metadata.robots).toEqual({ index: false, follow: true });
    expect(metadata.description).not.toContain("Shop the exact pieces");
  });

  it("hides a profile that does not exist", async () => {
    getCreatorProfileServerPublic.mockResolvedValue(null);

    const metadata = await requestMetadata();

    expect(metadata.title).toBe("Profile not found");
    expect(metadata.robots).toMatchObject({ index: false });
  });
});
