import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRouter, useSearchParams } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "@/features/auth/context/AuthContext";
import { useCategories } from "@/features/categories/hooks/useCategories";
import { useInfiniteProducts } from "@/features/products/hooks/useInfiniteProducts";
import { useProductTypes } from "@/features/products/hooks/useProductTypes";
import { useFeatureFlagState } from "@/shared/hooks/useFeatureFlag";

import { ShopResults } from "./ShopResults";

vi.mock("next/navigation", () => ({
  useRouter: vi.fn(),
  useSearchParams: vi.fn(),
  usePathname: () => "/shop",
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

vi.mock("@/shared/hooks/useFeatureFlag", () => ({
  useFeatureFlagState: vi.fn(),
}));

const CATEGORIES = [{ id: "cat-tops", slug: "tops", name: "Tops", imageUrl: null }];

const PRODUCT = {
  id: "prod-1",
  brand: "Studio Nine",
  name: "Everyday Tee",
  price: 1500,
  creatorBuyerCount: 0,
  unitsSold: 0,
};

const replace = vi.fn();
const push = vi.fn();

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

beforeEach(() => {
  vi.mocked(useAuth).mockReturnValue({
    isAuthenticated: false,
    isAuthResolved: true,
  } as ReturnType<typeof useAuth>);

  vi.mocked(useRouter).mockReturnValue({
    push,
    replace,
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
    bfcacheId: "test-bfcache-id",
  });
  replace.mockClear();
  push.mockClear();

  vi.mocked(useCategories).mockReturnValue({
    data: CATEGORIES,
    isLoading: false,
  } as ReturnType<typeof useCategories>);

  vi.mocked(useProductTypes).mockReturnValue({
    data: [{ id: "pt-shirts", slug: "shirts", label: "Shirts" }],
    isLoading: false,
  } as ReturnType<typeof useProductTypes>);

  vi.mocked(useFeatureFlagState).mockReturnValue({ isEnabled: true, isResolved: true });
  mockSearchParams({ category: "tops" });
  mockInfiniteProducts({});
});

describe("ShopResults", () => {
  it("offers a retry instead of an empty shop when products fail to load", async () => {
    const user = userEvent.setup();
    const retryLoadingProducts = vi.fn();
    mockInfiniteProducts({ data: undefined, isError: true, refetch: retryLoadingProducts });
    render(<ShopResults />);

    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't load these pieces.");
    expect(screen.queryByText("No pieces here yet. Check back soon.")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(retryLoadingProducts).toHaveBeenCalledOnce();
  });

  it("keeps products on screen when a later refresh fails", () => {
    mockInfiniteProducts({ isError: true });
    render(<ShopResults />);

    expect(screen.getByText("Everyday Tee")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows the loaded grid once products resolve", () => {
    render(<ShopResults />);

    expect(screen.getByText("Everyday Tee")).toBeInTheDocument();
  });

  it("shows the loading skeleton immediately when a type filter selection is pending", async () => {
    const user = userEvent.setup();
    render(<ShopResults />);

    await user.click(screen.getByRole("button", { name: "Shirts" }));

    expect(screen.getByRole("status", { name: "Loading products" })).toBeInTheDocument();
    expect(replace).toHaveBeenCalledWith("/shop?category=tops&type=shirts", { scroll: false });
  });

  it("shows the loading skeleton while a requested category is still being resolved", () => {
    vi.mocked(useCategories).mockReturnValue({
      data: undefined,
      isLoading: true,
    } as ReturnType<typeof useCategories>);

    render(<ShopResults />);

    expect(screen.getByRole("status", { name: "Loading products" })).toBeInTheDocument();
  });

  it("shows the loading skeleton instead of stale anonymous data while auth is still resolving", () => {
    vi.mocked(useAuth).mockReturnValue({
      isAuthenticated: false,
      isAuthResolved: false,
    } as ReturnType<typeof useAuth>);

    render(<ShopResults />);

    expect(screen.getByRole("status", { name: "Loading products" })).toBeInTheDocument();
    expect(screen.queryByText("Everyday Tee")).not.toBeInTheDocument();
    expect(useInfiniteProducts).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }));
  });

  it("shows the Thrift only toggle regardless of whether a category is active", () => {
    mockSearchParams({});
    render(<ShopResults />);

    expect(screen.getByRole("button", { name: "Thrift only" })).toBeInTheDocument();
  });

  it("adds thrift=true to the URL and passes thrift:true to the query when toggled on", async () => {
    mockSearchParams({ category: "tops" });
    const user = userEvent.setup();
    render(<ShopResults />);

    await user.click(screen.getByRole("button", { name: "Thrift only" }));

    expect(replace).toHaveBeenCalledWith("/shop?category=tops&thrift=true", { scroll: false });
  });

  it("removes thrift from the URL when toggled back off", async () => {
    mockSearchParams({ category: "tops", thrift: "true" });
    const user = userEvent.setup();
    render(<ShopResults />);

    expect(screen.getByRole("button", { name: "Thrift only" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await user.click(screen.getByRole("button", { name: "Thrift only" }));

    expect(replace).toHaveBeenCalledWith("/shop?category=tops", { scroll: false });
  });

  it("passes thrift:true through to useInfiniteProducts when the toggle is active", () => {
    mockSearchParams({ thrift: "true" });
    render(<ShopResults />);

    expect(useInfiniteProducts).toHaveBeenCalledWith(expect.objectContaining({ thrift: true }));
  });

  it("shows an empty-shop message when no category filter is requested and there is nothing to sell", () => {
    mockSearchParams({});
    mockInfiniteProducts({
      data: {
        pages: [{ products: [], nextCursor: null, total: 0, brandCount: 0 }],
        pageParams: [undefined],
      },
    });

    render(<ShopResults />);

    expect(screen.getByText("No pieces here yet. Check back soon.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Shirts" })).not.toBeInTheDocument();
  });

  it("does not print a zero count above an empty result, only the empty message", () => {
    mockSearchParams({});
    mockInfiniteProducts({
      data: {
        pages: [{ products: [], nextCursor: null, total: 0, brandCount: 0 }],
        pageParams: [undefined],
      },
    });

    render(<ShopResults />);

    expect(screen.queryByText(/0 pieces/)).not.toBeInTheDocument();
    expect(screen.queryByText(/from 0 brands/)).not.toBeInTheDocument();
  });

  it("uses singular wording when there is one piece from one brand", () => {
    mockInfiniteProducts({});

    render(<ShopResults />);

    expect(screen.getByText("1 piece from 1 brand")).toBeInTheDocument();
  });

  it("offers a way back to everything when the thrift filter finds nothing", async () => {
    const user = userEvent.setup();
    mockSearchParams({ thrift: "true" });
    mockInfiniteProducts({
      data: {
        pages: [{ products: [], nextCursor: null, total: 0, brandCount: 0 }],
        pageParams: [undefined],
      },
    });

    render(<ShopResults />);

    expect(screen.getByText("No thrift pieces here yet.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show all pieces" }));

    expect(replace).toHaveBeenCalledWith(expect.not.stringContaining("thrift=true"), {
      scroll: false,
    });
  });

  it("combines the audience with every filter already in the URL", async () => {
    const user = userEvent.setup();
    mockSearchParams({ category: "tops", thrift: "true", sort: "trending" });
    render(<ShopResults />);

    await user.click(screen.getByRole("button", { name: "Women" }));

    expect(replace).toHaveBeenCalledWith(
      "/shop?category=tops&thrift=true&sort=trending&audience=women",
      { scroll: false },
    );
  });

  it("keeps the audience when a type is chosen", async () => {
    const user = userEvent.setup();
    mockSearchParams({ category: "tops", audience: "men" });
    render(<ShopResults />);

    expect(useInfiniteProducts).toHaveBeenCalledWith(expect.objectContaining({ audience: "MEN" }));
    await user.click(screen.getByRole("button", { name: "Shirts" }));

    expect(replace).toHaveBeenCalledWith("/shop?category=tops&audience=men&type=shirts", {
      scroll: false,
    });
  });

  it("offers a way back to everything when an audience has no pieces", async () => {
    const user = userEvent.setup();
    mockSearchParams({ audience: "unisex" });
    mockInfiniteProducts({
      data: {
        pages: [{ products: [], nextCursor: null, total: 0, brandCount: 0 }],
        pageParams: [undefined],
      },
    });
    render(<ShopResults />);

    expect(screen.getByText("No pieces here yet under Unisex.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show all pieces" }));

    expect(replace).toHaveBeenCalledWith("/shop?", { scroll: false });
  });

  it("ignores an audience in the URL while the filter is switched off", () => {
    vi.mocked(useFeatureFlagState).mockReturnValue({ isEnabled: false, isResolved: true });
    mockSearchParams({ audience: "women" });
    render(<ShopResults />);

    expect(screen.queryByRole("group", { name: "Show clothing for" })).not.toBeInTheDocument();
    expect(useInfiniteProducts).toHaveBeenCalledWith(
      expect.objectContaining({ audience: undefined, enabled: true }),
    );
  });

  it("waits to know if the filter is on before loading an audience link", () => {
    vi.mocked(useFeatureFlagState).mockReturnValue({ isEnabled: false, isResolved: false });
    mockSearchParams({ audience: "women" });
    render(<ShopResults />);

    expect(screen.getByRole("status", { name: "Loading products" })).toBeInTheDocument();
    expect(useInfiniteProducts).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }));
  });
});
