import { z } from "zod";

import { brandShipmentSummarySchema } from "@/features/brand-orders/api/brandOrdersSchemas";

const brandOverviewKpisSchema = z.object({
  lifetimeRevenue: z.number(),
  periodDays: z.number(),
  periodRevenue: z.number(),
  previousPeriodRevenue: z.number(),
  periodOrderCount: z.number(),
  availablePayout: z.number().nullable(),
  pendingPayout: z.number().nullable(),
  productCount: z.number(),
  lowStockCount: z.number(),
  unfulfilledItemCount: z.number(),
});

const brandOverviewTrendPointSchema = z.object({
  date: z.string(),
  revenue: z.number(),
  orderCount: z.number(),
});

const brandTopProductSchema = z.object({
  id: z.string(),
  name: z.string(),
  imageUrl: z.string().nullable(),
  unitsSold: z.number(),
  revenue: z.number(),
});

const brandLowStockProductSchema = z.object({
  id: z.string(),
  name: z.string(),
  imageUrl: z.string().nullable(),
  stockLeft: z.number(),
});

export const brandOverviewSchema = z.object({
  kpis: brandOverviewKpisSchema,
  trend: z.array(brandOverviewTrendPointSchema),
  topProducts: z.array(brandTopProductSchema),
  lowStockProducts: z.array(brandLowStockProductSchema),
  recentOrders: z.array(brandShipmentSummarySchema),
});
export type BrandOverview = z.infer<typeof brandOverviewSchema>;
export type BrandOverviewTrendPoint = z.infer<typeof brandOverviewTrendPointSchema>;
