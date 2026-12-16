import { millisecondsInDay, millisecondsInHour } from "date-fns/constants";

import { SELLABLE_BRAND_WHERE } from "#constants/sellable-brand.constants.js";
import { prisma } from "#db/prisma.js";
import { Prisma } from "#generated/prisma/client.js";
import { AccountStatus, ProductStatus } from "#generated/prisma/enums.js";

import { METRIC_RETENTION_DAYS } from "./trending.constants.js";
import type { MetricBucket, ProductTrendMeta, TrendDailyActivity } from "./trending.types.js";

const TODAY_COUNTED_IN_WINDOW = 1;

const upsertPurchaseUnitsBucket = (bucketStart: Date, bucketEnd: Date) => prisma.$executeRaw`
  INSERT INTO product_trend_metrics (id, product_id, bucket_start, purchase_units, updated_at)
  SELECT gen_random_uuid(), oi.product_id, ${bucketStart}, SUM(oi.qty), now()
  FROM order_items oi
  JOIN orders o ON o.id = oi.order_id
  WHERE oi.created_at >= ${bucketStart} AND oi.created_at < ${bucketEnd}
    AND o.fulfilment_status != 'CANCELLED'
    AND o.payment_status IN ('PAID', 'DUE')
  GROUP BY oi.product_id
  ON CONFLICT (product_id, bucket_start)
  DO UPDATE SET purchase_units = excluded.purchase_units, updated_at = now();
`;

const upsertCartAddsBucket = (bucketStart: Date, bucketEnd: Date) => prisma.$executeRaw`
  INSERT INTO product_trend_metrics (id, product_id, bucket_start, cart_adds, updated_at)
  SELECT gen_random_uuid(), product_id, ${bucketStart}, COUNT(*), now()
  FROM cart_items
  WHERE created_at >= ${bucketStart} AND created_at < ${bucketEnd}
  GROUP BY product_id
  ON CONFLICT (product_id, bucket_start)
  DO UPDATE SET cart_adds = excluded.cart_adds, updated_at = now();
`;

const upsertSavesBucket = (bucketStart: Date, bucketEnd: Date) => prisma.$executeRaw`
  INSERT INTO product_trend_metrics (id, product_id, bucket_start, saves, updated_at)
  SELECT gen_random_uuid(), product_id, ${bucketStart}, COUNT(*), now()
  FROM saved_products
  WHERE created_at >= ${bucketStart} AND created_at < ${bucketEnd}
  GROUP BY product_id
  ON CONFLICT (product_id, bucket_start)
  DO UPDATE SET saves = excluded.saves, updated_at = now();
`;

const upsertCreatorTagsBucket = (bucketStart: Date, bucketEnd: Date) => prisma.$executeRaw`
  INSERT INTO product_trend_metrics (id, product_id, bucket_start, creator_tags, updated_at)
  SELECT gen_random_uuid(), product_id, ${bucketStart}, COUNT(*), now()
  FROM creator_look_products
  WHERE created_at >= ${bucketStart} AND created_at < ${bucketEnd}
  GROUP BY product_id
  ON CONFLICT (product_id, bucket_start)
  DO UPDATE SET creator_tags = excluded.creator_tags, updated_at = now();
`;

const upsertTagClicksBucket = (bucketStart: Date, bucketEnd: Date) => prisma.$executeRaw`
  INSERT INTO product_trend_metrics (id, product_id, bucket_start, tag_clicks, updated_at)
  SELECT gen_random_uuid(), product_id, ${bucketStart}, COUNT(DISTINCT session_id), now()
  FROM creator_look_tag_clicks
  WHERE created_at >= ${bucketStart} AND created_at < ${bucketEnd}
  GROUP BY product_id
  ON CONFLICT (product_id, bucket_start)
  DO UPDATE SET tag_clicks = excluded.tag_clicks, updated_at = now();
`;

const upsertProductMetricsForHour = (bucketStart: Date): Promise<unknown> => {
  const bucketEnd = new Date(bucketStart.getTime() + millisecondsInHour);
  return Promise.all([
    upsertPurchaseUnitsBucket(bucketStart, bucketEnd),
    upsertCartAddsBucket(bucketStart, bucketEnd),
    upsertSavesBucket(bucketStart, bucketEnd),
    upsertCreatorTagsBucket(bucketStart, bucketEnd),
    upsertTagClicksBucket(bucketStart, bucketEnd),
  ]);
};

export const trendingRepository = {
  async upsertHourlyMetrics(bucketStart: Date): Promise<void> {
    const previousBucketStart = new Date(bucketStart.getTime() - millisecondsInHour);
    await Promise.all([
      upsertProductMetricsForHour(bucketStart),
      upsertProductMetricsForHour(previousBucketStart),
    ]);
  },

  async deleteMetricsOlderThan(cutoff: Date): Promise<number> {
    const { count } = await prisma.productTrendMetric.deleteMany({
      where: { bucketStart: { lt: cutoff } },
    });
    return count;
  },

  listDailyActivity(productId: string): Promise<TrendDailyActivity[]> {
    return prisma.$queryRaw<TrendDailyActivity[]>(Prisma.sql`
      WITH days AS (
        SELECT generate_series(
          date_trunc('day', now() AT TIME ZONE 'UTC')
            - make_interval(days => ${METRIC_RETENTION_DAYS - TODAY_COUNTED_IN_WINDOW}),
          date_trunc('day', now() AT TIME ZONE 'UTC'),
          interval '1 day'
        ) AS day
      ),
      daily AS (
        SELECT
          date_trunc('day', bucket_start) AS day,
          SUM(purchase_units)::int AS purchase_units,
          SUM(purchase_units + cart_adds + saves + creator_tags + tag_clicks)::int AS total_actions
        FROM product_trend_metrics
        WHERE product_id = ${productId}::uuid
        GROUP BY 1
      )
      SELECT
        to_char(days.day, 'YYYY-MM-DD') AS date,
        COALESCE(daily.purchase_units, 0)::int AS "purchaseUnits",
        COALESCE(daily.total_actions, 0)::int AS "totalActions"
      FROM days
      LEFT JOIN daily ON daily.day = days.day
      ORDER BY days.day
    `);
  },

  async listRecentMetricBuckets(sinceDays: number): Promise<MetricBucket[]> {
    const since = new Date(Date.now() - sinceDays * millisecondsInDay);
    return prisma.productTrendMetric.findMany({
      where: { bucketStart: { gte: since } },
      orderBy: [{ productId: "asc" }, { bucketStart: "asc" }],
      select: {
        productId: true,
        bucketStart: true,
        purchaseUnits: true,
        cartAdds: true,
        saves: true,
        creatorTags: true,
        tagClicks: true,
      },
    });
  },

  async listActiveProductMeta(productIds: string[]): Promise<ProductTrendMeta[]> {
    if (productIds.length === 0) return [];
    return prisma.product.findMany({
      where: {
        id: { in: productIds },
        status: ProductStatus.APPROVED,
        deletedAt: null,
        brand: SELLABLE_BRAND_WHERE,
      },
      select: { id: true, brandId: true, productTypeId: true, createdAt: true },
    });
  },
};
