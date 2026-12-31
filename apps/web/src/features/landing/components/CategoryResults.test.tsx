import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRouter, useSearchParams } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/features/auth/context/AuthContext";
import { useCategories } from "@/features/categories/hooks/useCategories";
import { useInfiniteProducts } from "@/features/products/hooks/useInfiniteProducts";
import { useProductTypes } from "@/features/products/hooks/useProductTypes";
import { useFeatureFlagState } from "@/shared/hooks/useFeatureFlag";

import {
  CategorySelectionProvider,
  useCategorySelection,
} from "../context/CategorySelectionContext";
import { CategoryResults } from "./CategoryResults";

vi.mock("next/navigation", () => ({
  useRouter: vi.fn(),
  useSearchParams: vi.fn(),
  usePathname: () => "/",
}));

vi.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/features/auth/context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/features/auth", () => ({
  useAuth: () => ({ isAuthenticated: false, isAuthResolved: true }),
}));

vi.mock("@/features/wishlist", () => ({
  useToggleWishlist: () => ({ mutate: vi.fn() }),
}));

vi.mock("@/features/categories/hooks/useCategories", () => ({
  useCategories: vi.fn(),
}));

vi.mock("@/features/products/hooks/useInfiniteProducts", () => ({
  useInfiniteProducts: vi.fn(),
}));

vi.mock("@/features/products/hooks/useProductTypes", () => ({
  useProductTypes: vi.fn(),
}));

vi.mock("@/features/categories/hooks/useTastePreferences", () => ({
  useTastePreferences: () => ({
    storedSlugs: null,
    isCustomized: false,
    save: vi.fn(),
    reset: vi.fn(),
  }),
}));

vi.mock("@/shared/hooks/useFeatureFlag", () => ({
  useFeatureFlag: () => false,
  useFeatureFlagState: vi.fn(),
}));

vi.mock("@/shared/hooks/useIsHydrated", () => ({
  useIsHydrated: () => true,
}));

const CATEGORIES = [
  { id: "cat-tops", slug: "tops", name: "Tops", imageUrl: null },
  { id: "cat-dresses", slug: "dresses", name: "Dresses", imageUrl: null },
];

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

const PRODUCT = {
  id: "prod-1",
  brand: "Studio Nine",
  name: "Everyday Tee",
  price: 1500,
  effectivePrice: 1500,
  discountPercent: null,
  type: "tops",
  categorySlugs: ["tops"],
  imageUrl: null,
  lowStock: false,
  isNew: false,
  isSaved: false,
  isThrift: false,
  thriftConditionRating: null,
  thriftConditionNotes: null,
  isSoldOut: false,
  creatorBuyerCount: 0,
  unitsSold: 0,
  avgRating: null,
  reviewCount: 0,
  audience: null,
};

const replace = vi.fn();

const mockSearchParams = (params: Record<string, string>) => {
  vi.mocked(useSearchParams).mockReturnValue(
    new URLSearchParams(params) as ReturnType<typeof useSearchParams>,
  );
};

const mockInfiniteProducts = (overrides: Partial<ReturnType<typeof useInfiniteProducts>>) => {
  vi.mocked(useInfiniteProducts).mockReturnValue({
    data: { pages: [{ products: [PRODUCT], nextCursor: null, total: 1, brandCount: 1 }] },
    fetchNextPage: vi.fn(),
    hasNextPage: false,
    isFetchingNextPage: false,
    isLoading: false,
    ...overrides,
  } as ReturnType<typeof useInfiniteProducts>);
};

const TriggerPendingChoice = ({ slug }: { slug: string }) => {
  const { markCategoryPending, audienceChoice } = useCategorySelection();
  return (
    <>
      <button type="button" onClick={() => markCategoryPending(slug)}>
        trigger-pending-category
      </button>
      <button type="button" onClick={() => audienceChoice.markAudiencePending("WOMEN")}>
        trigger-pending-audience
      </button>
    </>
  );
};

const renderCategoryResults = () =>
  render(
    <CategorySelectionProvider>
      <TriggerPendingChoice slug="dresses" />
      <CategoryResults />
    </CategorySelectionProvider>,
  );

beforeEach(() => {
  vi.mocked(useAuth).mockReturnValue({
    isAuthenticated: false,
    isAuthResolved: true,
  } as ReturnType<typeof useAuth>);

  vi.mocked(useRouter).mockReturnValue({
    push: vi.fn(),
    replace,
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
    bfcacheId: "test-bfcache-id",
  });
  replace.mockClear();

  vi.mocked(useCategories).mockReturnValue({
    data: CATEGORIES,
    isLoading: false,
  } as ReturnType<typeof useCategories>);

  vi.mocked(useProductTypes).mockReturnValue({
    data: [] as { id: string; slug: string; label: string }[],
    isLoading: false,
  } as ReturnType<typeof useProductTypes>);

  vi.mocked(useFeatureFlagState).mockReturnValue({ isEnabled: true, isResolved: true });
  mockSearchParams({ category: "tops" });
  mockInfiniteProducts({});
});

describe("CategoryResults", () => {
  it("shows the loaded grid once products resolve", () => {
    renderCategoryResults();

    expect(screen.getByText("Everyday Tee")).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "Loading products" })).not.toBeInTheDocument();
  });

  it("shows the loading skeleton immediately when a category selection is pending, even though the product query itself isn't loading", async () => {
    const user = userEvent.setup();
    renderCategoryResults();

    await user.click(screen.getByText("trigger-pending-category"));

    expect(screen.getByRole("status", { name: "Loading products" })).toBeInTheDocument();
    expect(screen.queryByText("Everyday Tee")).not.toBeInTheDocument();
  });

  it("shows the loading skeleton immediately when a type filter selection is pending", async () => {
    const user = userEvent.setup();
    vi.mocked(useProductTypes).mockReturnValue({
      data: [{ id: "pt-shirts", slug: "shirts", label: "Shirts" }],
      isLoading: false,
    } as ReturnType<typeof useProductTypes>);

    renderCategoryResults();
    await user.click(screen.getByRole("button", { name: "Shirts" }));

    expect(screen.getByRole("status", { name: "Loading products" })).toBeInTheDocument();
    expect(replace).toHaveBeenCalledWith("/?category=tops&type=shirts", { scroll: false });
  });

  it("shows the loading skeleton while the categories list itself is still loading", () => {
    vi.mocked(useCategories).mockReturnValue({
      data: undefined,
      isLoading: true,
    } as ReturnType<typeof useCategories>);

    renderCategoryResults();

    expect(screen.getByRole("status", { name: "Loading products" })).toBeInTheDocument();
  });

  it("shows the loading skeleton instead of stale anonymous data while auth is still resolving", () => {
    vi.mocked(useAuth).mockReturnValue({
      isAuthenticated: false,
      isAuthResolved: false,
    } as ReturnType<typeof useAuth>);

    renderCategoryResults();

    expect(screen.getByRole("status", { name: "Loading products" })).toBeInTheDocument();
    expect(screen.queryByText("Everyday Tee")).not.toBeInTheDocument();
    expect(useInfiniteProducts).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }));
  });

  it("renders nothing when there is no category to show", () => {
    vi.mocked(useCategories).mockReturnValue(
      buildQuerySuccessResult([]) as ReturnType<typeof useCategories>,
    );

    const { container } = renderCategoryResults();

    expect(container.querySelector("section")).not.toBeInTheDocument();
  });

  it("links View all to the shop with the current category and type", () => {
    mockSearchParams({ category: "tops", type: "shirts" });

    renderCategoryResults();

    expect(screen.getByRole("link", { name: /View all/ })).toHaveAttribute(
      "href",
      "/shop?category=tops&type=shirts",
    );
  });

  it("shows two rows of products and leaves the rest to View all", () => {
    const products = Array.from({ length: 12 }, (_, index) => ({
      ...PRODUCT,
      id: `prod-${index}`,
      name: `Piece ${index + 1}`,
    }));
    mockInfiniteProducts({
      data: {
        pages: [{ products, nextCursor: "next", total: 40, brandCount: 3 }],
        pageParams: [undefined],
      },
      hasNextPage: true,
    });

    renderCategoryResults();

    expect(screen.getByText("Piece 10")).toBeInTheDocument();
    expect(screen.queryByText("Piece 11")).not.toBeInTheDocument();
    expect(screen.getByText("40 pieces from 3 brands")).toBeInTheDocument();
  });

  it("does not print a zero count above an empty category, only the empty message", () => {
    mockInfiniteProducts({
      data: {
        pages: [{ products: [], nextCursor: null, total: 0, brandCount: 0 }],
        pageParams: [undefined],
      },
    });

    renderCategoryResults();

    expect(screen.queryByText(/0 pieces/)).not.toBeInTheDocument();
    expect(screen.getByText("No pieces in Tops yet. Check back soon.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /View all/ })).not.toBeInTheDocument();
  });

  it("hides View all while the results are still loading", () => {
    mockInfiniteProducts({ data: undefined, isLoading: true });

    renderCategoryResults();

    expect(screen.queryByRole("link", { name: /View all/ })).not.toBeInTheDocument();
  });

  it("offers to show the whole category when a chosen type has no pieces", async () => {
    const user = userEvent.setup();
    mockSearchParams({ category: "tops", type: "shirts" });
    vi.mocked(useProductTypes).mockReturnValue({
      data: [{ id: "pt-shirts", slug: "shirts", label: "Shirts" }],
      isLoading: false,
    } as ReturnType<typeof useProductTypes>);
    mockInfiniteProducts({
      data: {
        pages: [{ products: [], nextCursor: null, total: 0, brandCount: 0 }],
        pageParams: [undefined],
      },
    });

    renderCategoryResults();

    expect(screen.getByText("No pieces of this type yet.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show all Tops" }));

    expect(replace).toHaveBeenCalledWith("/?category=tops", { scroll: false });
  });

  it("shows the loading skeleton immediately when an audience choice is pending", async () => {
    const user = userEvent.setup();
    renderCategoryResults();

    await user.click(screen.getByText("trigger-pending-audience"));

    expect(screen.getByRole("status", { name: "Loading products" })).toBeInTheDocument();
  });

  it("keeps the audience when a type is chosen", async () => {
    const user = userEvent.setup();
    mockSearchParams({ category: "tops", audience: "men" });
    vi.mocked(useProductTypes).mockReturnValue({
      data: [{ id: "pt-shirts", slug: "shirts", label: "Shirts" }],
      isLoading: false,
    } as ReturnType<typeof useProductTypes>);

    renderCategoryResults();
    await user.click(screen.getByRole("button", { name: "Shirts" }));

    expect(replace).toHaveBeenCalledWith("/?category=tops&type=shirts&audience=men", {
      scroll: false,
    });
  });

  it("loads the audience in the URL and carries it to View all", () => {
    mockSearchParams({ category: "tops", audience: "men" });

    renderCategoryResults();

    expect(useInfiniteProducts).toHaveBeenCalledWith(expect.objectContaining({ audience: "MEN" }));
    expect(screen.getByRole("link", { name: /View all/ })).toHaveAttribute(
      "href",
      "/shop?category=tops&audience=men",
    );
  });

  it("offers the whole category when an audience has no pieces", async () => {
    const user = userEvent.setup();
    mockSearchParams({ category: "tops", audience: "men" });
    mockInfiniteProducts({
      data: {
        pages: [{ products: [], nextCursor: null, total: 0, brandCount: 0 }],
        pageParams: [undefined],
      },
    });

    renderCategoryResults();

    expect(screen.getByText("No pieces in Tops yet under Men.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show all Tops" }));

    expect(replace).toHaveBeenCalledWith("/?category=tops", { scroll: false });
  });

  it("ignores the audience while the switch is off", () => {
    vi.mocked(useFeatureFlagState).mockReturnValue({ isEnabled: false, isResolved: true });
    mockSearchParams({ category: "tops", audience: "men" });

    renderCategoryResults();

    expect(useInfiniteProducts).toHaveBeenCalledWith(
      expect.objectContaining({ audience: undefined, enabled: true }),
    );
  });

  it("waits to know if the filter is on before loading an audience link", () => {
    vi.mocked(useFeatureFlagState).mockReturnValue({ isEnabled: false, isResolved: false });
    mockSearchParams({ category: "tops", audience: "men" });

    renderCategoryResults();

    expect(useInfiniteProducts).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }));
    expect(screen.getByRole("status", { name: "Loading products" })).toBeInTheDocument();
  });

  it("describes the results with singular wording for one piece from one brand", () => {
    renderCategoryResults();

    expect(screen.getByText("1 piece from 1 brand")).toBeInTheDocument();
  });
});
