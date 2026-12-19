import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { UserRole } from "@/features/auth/types";
import { useSharedPhoto } from "@/features/pwa";

import { ShareTargetComposer } from "./ShareTargetComposer";

const push = vi.fn();
const replace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
}));

vi.mock("@/features/pwa", () => ({ useSharedPhoto: vi.fn() }));

vi.mock("@/features/creator-dashboard/looks/components/PostModal", () => ({
  PostModal: ({ initialPhotoFile }: { initialPhotoFile?: File | null }) => (
    <div data-testid="post-modal">{initialPhotoFile?.name}</div>
  ),
}));

const sharedPhotoQuery = (
  overrides: Partial<ReturnType<typeof useSharedPhoto>> = {},
): ReturnType<typeof useSharedPhoto> =>
  ({
    data: null,
    isLoading: false,
    ...overrides,
  }) as ReturnType<typeof useSharedPhoto>;

beforeEach(() => {
  push.mockClear();
  replace.mockClear();
});

describe("ShareTargetComposer", () => {
  it("renders nothing while the shared photo is still being read", () => {
    vi.mocked(useSharedPhoto).mockReturnValue(sharedPhotoQuery({ isLoading: true }));

    const { container } = render(<ShareTargetComposer role={UserRole.CUSTOMER} />);

    expect(container).toBeEmptyDOMElement();
  });

  it("tells a non-shopper account that posting is for shoppers", () => {
    vi.mocked(useSharedPhoto).mockReturnValue(sharedPhotoQuery());

    render(<ShareTargetComposer role={UserRole.BRAND_OWNER} />);

    expect(screen.getByText("Posting is for shopper accounts")).toBeInTheDocument();
  });

  it("explains that nothing was shared when a shopper arrives with no photo", () => {
    vi.mocked(useSharedPhoto).mockReturnValue(sharedPhotoQuery({ data: null }));

    render(<ShareTargetComposer role={UserRole.CUSTOMER} />);

    expect(screen.getByText("Nothing was shared")).toBeInTheDocument();
  });

  it("opens the compose modal pre-loaded with the shared photo for any shopper", () => {
    const sharedPhoto = new File(["bytes"], "shared-photo", { type: "image/jpeg" });
    vi.mocked(useSharedPhoto).mockReturnValue(sharedPhotoQuery({ data: sharedPhoto }));

    render(<ShareTargetComposer role={UserRole.CUSTOMER} />);

    expect(screen.getByTestId("post-modal")).toHaveTextContent("shared-photo");
  });
});
