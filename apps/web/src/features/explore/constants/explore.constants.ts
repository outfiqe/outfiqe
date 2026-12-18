import { Home, LayoutGrid, Rows3, Shirt, TrendingUp, Users } from "lucide-react";
import type { ComponentType } from "react";

export const LIST_FEED_COLUMN_CLASS_NAME =
  "mx-auto flex w-full max-w-[max(20rem,min(36rem,calc((100dvh-10.5rem)*0.8)))] flex-col";

export const LIST_POST_MEDIA_CLASS_NAME = "max-h-[calc(100dvh-10.5rem)]";

export const EXPLORE_QUERY_PARAM = {
  TAB: "tab",
  LAYOUT: "layout",
} as const;

export type ExploreQueryParamKey = (typeof EXPLORE_QUERY_PARAM)[keyof typeof EXPLORE_QUERY_PARAM];

export const EXPLORE_TAB = {
  FOR_YOU: "for_you",
  FOLLOWING: "following",
  TRENDING: "trending",
  BUILDS: "builds",
} as const;

export type ExploreTabValue = (typeof EXPLORE_TAB)[keyof typeof EXPLORE_TAB];

export const WORK_ACCOUNT_LOCKED_EXPLORE_TABS: readonly ExploreTabValue[] = [
  EXPLORE_TAB.FOR_YOU,
  EXPLORE_TAB.FOLLOWING,
];

export const WORK_ACCOUNT_LOCKED_TAB_TOOLTIP =
  "For you and Following are built from a member's own follows and cheriqs, which staff and rider accounts don't have. Browse Trending to see what's popular.";

export const FEED_LAYOUT = {
  GRID: "grid",
  LIST: "list",
} as const;

export type FeedLayout = (typeof FEED_LAYOUT)[keyof typeof FEED_LAYOUT];

type IconComponent = ComponentType<{ className?: string }>;

export type ExploreFixedTab = {
  value: ExploreTabValue;
  label: string;
  icon: IconComponent;
};

export const EXPLORE_FIXED_TABS: ExploreFixedTab[] = [
  { value: EXPLORE_TAB.FOR_YOU, label: "For you", icon: Home },
  { value: EXPLORE_TAB.FOLLOWING, label: "Following", icon: Users },
  { value: EXPLORE_TAB.TRENDING, label: "Trending", icon: TrendingUp },
];

export type FeedLayoutOption = {
  value: FeedLayout;
  label: string;
  icon: IconComponent;
};

export const FEED_LAYOUT_OPTIONS: FeedLayoutOption[] = [
  { value: FEED_LAYOUT.GRID, label: "Grid", icon: LayoutGrid },
  { value: FEED_LAYOUT.LIST, label: "List", icon: Rows3 },
];

export const MASONRY_BREAKPOINT_COLUMNS = { default: 3, 1279: 2, 639: 1 };

export const EXPLORE_GRID_WIDE_SCREEN_COLUMN_COUNT = 3;
export const EXPLORE_GRID_HANDHELD_COLUMN_COUNT = 2;

export const EXPLORE_GRID_BREAKPOINT_COLUMNS = {
  default: EXPLORE_GRID_WIDE_SCREEN_COLUMN_COUNT,
  1279: EXPLORE_GRID_HANDHELD_COLUMN_COUNT,
};

export const SUGGESTED_CREATORS_MODAL_PAGE_SIZE = 12;

export const COMMENT_REPLY_PREVIEW_COUNT = 2;

export const BUILDS_EXPLORE_TAB: ExploreFixedTab = {
  value: EXPLORE_TAB.BUILDS,
  label: "Builds",
  icon: Shirt,
};
