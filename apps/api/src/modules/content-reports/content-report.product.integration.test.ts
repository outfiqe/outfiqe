import request from "supertest";
import { describe, expect, it } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import { ContentReportStatus, ProductStatus } from "#generated/prisma/enums.js";
import { createAdminSession } from "#test/integration/auth-helpers.js";
import { REAL_BROWSER_UA } from "#test/integration/browser-user-agent.js";
import { createPurchasableProduct } from "#test/integration/order-fixtures.js";
import { testApp } from "#test/integration/test-app.js";

const reportTarget = (targetType: string, targetId: string, reason: string) =>
  request(testApp)
    .post("/api/content-reports")
    .set("User-Agent", REAL_BROWSER_UA)
    .send({ targetType, targetId, reason });

describe("product reports", () => {
  it("queues a counterfeit report and takes the product off the storefront when upheld", async () => {
    const admin = await createAdminSession();
    const { product, brand } = await createPurchasableProduct(1_000);

    const submitted = await reportTarget("PRODUCT", product.id, "COUNTERFEIT");
    const queue = await request(testApp)
      .get("/api/content-reports?status=OPEN")
      .set("Authorization", admin.authHeader);
    const [report] = queue.body.data.items;
    const resolved = await request(testApp)
      .post(`/api/content-reports/${report.id}/resolve`)
      .set("Authorization", admin.authHeader)
      .send({ action: "REMOVE_CONTENT" });

    expect(submitted.status).toBe(HTTP_STATUS.ACCEPTED);
    expect(report.target).toMatchObject({
      productId: product.id,
      isRemoved: false,
      author: { id: brand.id, handle: null },
    });
    expect(resolved.body.data).toEqual({ contentRemoved: true });
    expect(await prisma.product.findUniqueOrThrow({ where: { id: product.id } })).toMatchObject({
      status: ProductStatus.REJECTED,
    });
    expect(
      await prisma.contentReport.findUniqueOrThrow({ where: { id: report.id } }),
    ).toMatchObject({ status: ContentReportStatus.ACTIONED });
  });

  it("keeps the counterfeit reason to products", async () => {
    const { product } = await createPurchasableProduct(1_000);

    const response = await reportTarget("CREATOR_LOOK", product.id, "COUNTERFEIT");

    expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
  });
});
