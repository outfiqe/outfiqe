import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { useCategories } from "@/features/categories/hooks/useCategories";
import { useFeatureFlagState } from "@/shared/hooks/useFeatureFlag";

import { CategorySelectionProvider } from "../context/CategorySelectionContext";
import { scrollToTasteResults } from "../utils/scrollToTasteResults";
import { TasteCategories } from "./TasteCategories";

const { replace, searchParams } = vi.hoisted(() => ({
  replace: vi.fn(),
  searchParams: { current: "" },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  useSearchParams: () => new URLSearchParams(searchParams.current),
}));

vi.mock("@/features/categories/hooks/useCategories", () => ({ useCategories: vi.fn() }));

vi.mock("@/features/auth", () => ({ useAuth: () => ({ isAuthResolved: true }) }));

vi.mock("@/features/categories/hooks/useTastePreferences", () => ({
  useTastePreferences: () => ({
    storedSlugs: null,
    isCustomized: false,
    save: vi.fn(),
    reset: vi.fn(),
  }),
}));

vi.mock("@/shared/hooks/useFeatureFlag", () => ({
  useFeatureFlagState: vi.fn(() => ({ isEnabled: true, isResolved: true })),
}));

vi.mock("../utils/scrollToTasteResults", () => ({ scrollToTasteResults: vi.fn() }));

const buildCategory = (slug: string, name: string) => ({
  id: slug,
  slug,
  name,
  imageUrl: null,
  productCount: 0,
});

const buildQuerySuccessResult = <TData,>(data: TData) => ({
  data,
  dataUpdatedAt: 0,
  error: null,
  errorUpdatedAt: 0,
  failureCount: 0,
  failureReason: null,
  errorUpdateCount: 0,
  isError: false as const,
  isFetched: true,
  isFetchedAfterMount: true,
  isFetching: false,
  isLoading: false as const,
  isPending: false as const,
  isLoadingError: false as const,
  isInitialLoading: false,
  isPaused: false,
  isPlaceholderData: false as const,
  isRefetchError: false as const,
  isRefetching: false,
  isStale: false,
  isSuccess: true as const,
  isEnabled: true,
  refetch: vi.fn(),
  status: "success" as const,
  fetchStatus: "idle" as const,
  promise: Promise.resolve(data),
});

const buildQueryLoadingResult = () => ({
  data: undefined,
  dataUpdatedAt: 0,
  error: null,
  errorUpdatedAt: 0,
  failureCount: 0,
  failureReason: null,
  errorUpdateCount: 0,
  isError: false as const,
  isFetched: false,
  isFetchedAfterMount: false,
  isFetching: true,
  isLoading: true as const,
  isPending: true as const,
  isLoadingError: false as const,
  isInitialLoading: true,
  isPaused: false,
  isPlaceholderData: false as const,
  isRefetchError: false as const,
  isRefetching: false,
  isStale: true,
  isSuccess: false as const,
  isEnabled: true,
  refetch: vi.fn(),
  status: "pending" as const,
  fetchStatus: "fetching" as const,
  promise: new Promise(() => {}),
});

describe("TasteCategories", () => {
  it("clips the loading skeleton so it never becomes a scrollable, scrollbar-showing row", () => {
    vi.mocked(useCategories).mockReturnValue(
      buildQueryLoadingResult() as ReturnType<typeof useCategories>,
    );

    const { container } = render(<TasteCategories />);

    const skeletonRow = container.querySelector(".overflow-hidden");
    expect(skeletonRow).toBeInTheDocument();
    expect(skeletonRow).not.toHaveClass("overflow-x-auto");
    expect(container.querySelector(".overflow-x-auto")).not.toBeInTheDocument();
  });

  it("shows the loaded, scrollable categories once data arrives", () => {
    vi.mocked(useCategories).mockReturnValue(
      buildQuerySuccessResult([
        buildCategory("formal", "Formal"),
        buildCategory("casual", "Casual"),
      ]) as ReturnType<typeof useCategories>,
    );

    render(<TasteCategories />);

    expect(screen.getByRole("button", { name: "Formal" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Casual" })).toBeInTheDocument();
  });

  it("shows an empty state when there are no categories", () => {
    vi.mocked(useCategories).mockReturnValue(
      buildQuerySuccessResult([]) as ReturnType<typeof useCategories>,
    );

    render(<TasteCategories />);

    expect(screen.getByText("No categories yet — check back soon.")).toBeInTheDocument();
  });

  it("scrolls the results into view when a taste is picked so the change is noticed", async () => {
    vi.mocked(useCategories).mockReturnValue(
      buildQuerySuccessResult([
        buildCategory("formal", "Formal"),
        buildCategory("casual", "Casual"),
      ]) as ReturnType<typeof useCategories>,
    );

    render(<TasteCategories />);
    await userEvent.click(screen.getByRole("button", { name: "Casual" }));

    expect(scrollToTasteResults).toHaveBeenCalledTimes(1);
  });

  describe("audience filter", () => {
    const renderWithProvider = () => {
      vi.mocked(useCategories).mockReturnValue(
        buildQuerySuccessResult([
          buildCategory("formal", "Formal"),
          buildCategory("casual", "Casual"),
        ]) as ReturnType<typeof useCategories>,
      );
      return render(
        <CategorySelectionProvider>
          <TasteCategories />
        </CategorySelectionProvider>,
      );
    };

    it("keeps the chosen audience when another taste is picked", async () => {
      searchParams.current = "category=formal&type=shirts&audience=women";
      renderWithProvider();

      await userEvent.click(screen.getByRole("button", { name: "Casual" }));

      expect(replace).toHaveBeenLastCalledWith("/?category=casual&audience=women", {
        scroll: false,
      });
    });

    it("keeps the taste and type when an audience is chosen", async () => {
      searchParams.current = "category=casual&type=shirts";
      renderWithProvider();

      await userEvent.click(screen.getByRole("button", { name: "Men" }));

      expect(replace).toHaveBeenLastCalledWith("/?category=casual&type=shirts&audience=men", {
        scroll: false,
      });
      expect(screen.getByRole("button", { name: "Men" })).toHaveAttribute("aria-pressed", "true");
    });

    it("uses the taste on show when the visitor has not picked one", async () => {
      searchParams.current = "";
      renderWithProvider();

      await userEvent.click(screen.getByRole("button", { name: "Women" }));

      expect(replace).toHaveBeenLastCalledWith("/?category=formal&audience=women", {
        scroll: false,
      });
    });

    it("follows the server until the browser knows whether the filter is on", () => {
      vi.mocked(useFeatureFlagState).mockReturnValue({ isEnabled: false, isResolved: false });
      searchParams.current = "category=formal&audience=men";
      render(
        <CategorySelectionProvider isAudienceFilterOnFromServer>
          <TasteCategories />
        </CategorySelectionProvider>,
      );

      expect(screen.getByRole("button", { name: "Men" })).toHaveAttribute("aria-pressed", "true");
    });

    it("is hidden while the switch is off", () => {
      vi.mocked(useFeatureFlagState).mockReturnValue({ isEnabled: false, isResolved: true });
      renderWithProvider();

      expect(screen.queryByRole("group", { name: "Show clothing for" })).not.toBeInTheDocument();
    });
  });
});
