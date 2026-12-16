import { randomUUID } from "node:crypto";

import { BrandPermission } from "#constants/enums/brand-permission.enum.js";
import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import type { Prisma } from "#generated/prisma/client.js";
import { InventoryMovementKind, InventoryMovementSource } from "#generated/prisma/enums.js";
import { BrandActivityAction } from "#generated/prisma/enums.js";
import { requireBrandAccess } from "#lib/brand-guard.utils.js";
import { AppError } from "#middlewares/error-handler.js";
import { BRAND_ACTIVITY_TARGET_TYPE } from "#modules/brand-activity/brand-activity.constants.js";
import { brandActivityRepository } from "#modules/brand-activity/brand-activity.repository.js";
import type { BrandActor } from "#modules/brand-activity/brand-activity.types.js";
import { hasChanges } from "#modules/brand-activity/brand-activity.utils.js";
import { OUTBOX_TOPIC } from "#outbox/outbox.constants.js";
import { enqueueOutboxEvent } from "#outbox/outbox.service.js";

import { productErrors } from "../product.errors.js";
import { requireOwnedProduct } from "../product.guards.js";
import type { AdjustStockBody } from "../product.schemas.js";
import type {
  BrandProductSize,
  SizeStockDelta,
  StockLine,
  StockMovement,
} from "../product.types.js";
import { mergeStockLinesBySize, toStockChanges } from "../product.utils.js";
import { productInventoryRepository } from "./inventory.repository.js";

const recordStockChanges = async (
  tx: Prisma.TransactionClient,
  movement: StockMovement,
  sizeDeltas: SizeStockDelta[],
): Promise<void> => {
  if (sizeDeltas.length === 0) return;

  await productInventoryRepository.recordInventoryMovements(
    tx,
    sizeDeltas.map(({ sizeId, delta }) => ({ ...movement, sizeId, delta })),
  );
  await enqueueOutboxEvent(tx, {
    topic: OUTBOX_TOPIC.STOCK_CHANGED,
    aggregateId: movement.sourceId,
    payload: { sizeIds: sizeDeltas.map(({ sizeId }) => sizeId) },
  });
};

export const recordNewSizeStock = (
  tx: Prisma.TransactionClient,
  productId: string,
  sizes: BrandProductSize[],
): Promise<void> =>
  recordStockChanges(
    tx,
    {
      kind: InventoryMovementKind.SIZE_CREATED,
      sourceType: InventoryMovementSource.PRODUCT_SIZE,
      sourceId: productId,
    },
    sizes.map(({ id, stock }) => ({ sizeId: id, delta: stock })),
  );

export const productInventoryService = {
  async decrementStockForItems(
    tx: Prisma.TransactionClient,
    lines: StockLine[],
    movement: StockMovement,
  ): Promise<string[]> {
    const insufficientSizeIds: string[] = [];
    const committedLines: StockLine[] = [];
    for (const { sizeId, qty } of mergeStockLinesBySize(lines)) {
      const isDecremented = await productInventoryRepository.decrementStock(tx, sizeId, qty);
      if (isDecremented) committedLines.push({ sizeId, qty });
      else insufficientSizeIds.push(sizeId);
    }

    if (insufficientSizeIds.length > 0) {
      for (const { sizeId, qty } of committedLines) {
        await productInventoryRepository.restoreStock(tx, sizeId, qty);
      }
      return insufficientSizeIds;
    }

    await recordStockChanges(
      tx,
      movement,
      committedLines.map(({ sizeId, qty }) => ({ sizeId, delta: -qty })),
    );
    return insufficientSizeIds;
  },

  async restoreStockForItems(
    tx: Prisma.TransactionClient,
    lines: StockLine[],
    movement: StockMovement,
  ): Promise<void> {
    const restoredDeltas: SizeStockDelta[] = [];
    for (const { sizeId, qty } of mergeStockLinesBySize(lines)) {
      await productInventoryRepository.restoreStock(tx, sizeId, qty);
      restoredDeltas.push({ sizeId, delta: qty });
    }
    await recordStockChanges(tx, movement, restoredDeltas);
  },

  async adjustStock(
    actor: BrandActor,
    productId: string,
    { adjustments }: AdjustStockBody,
  ): Promise<BrandProductSize[]> {
    const brandId = await requireBrandAccess(actor.userId, BrandPermission.STOCK_MANAGE);
    await requireOwnedProduct(productId, brandId);

    const sizeIds = adjustments.map((adjustment) => adjustment.sizeId);
    const ownedSizeIds = new Set(
      await productInventoryRepository.findSizeIdsForProduct(productId, sizeIds),
    );
    const unknownSizeId = sizeIds.find((sizeId) => !ownedSizeIds.has(sizeId));
    if (unknownSizeId) {
      throw productErrors.sizeNotFound();
    }

    const sortedAdjustments = [...adjustments].sort((left, right) =>
      left.sizeId.localeCompare(right.sizeId),
    );

    return prisma.$transaction(async (tx) => {
      for (const { sizeId, delta } of sortedAdjustments) {
        if (delta > 0) {
          await productInventoryRepository.restoreStock(tx, sizeId, delta);
          continue;
        }

        const isDecremented = await productInventoryRepository.decrementStock(tx, sizeId, -delta);
        if (!isDecremented) {
          throw new AppError(
            "INSUFFICIENT_STOCK",
            "Can't reduce stock below what's available.",
            HTTP_STATUS.BAD_REQUEST,
            { sizeId },
          );
        }
      }

      await recordStockChanges(
        tx,
        {
          kind: InventoryMovementKind.BRAND_ADJUSTMENT,
          sourceType: InventoryMovementSource.BRAND_ADJUSTMENT,
          sourceId: randomUUID(),
        },
        sortedAdjustments,
      );

      const sizes = await productInventoryRepository.listSizesForProduct(productId, tx);
      const changes = toStockChanges(sizes, sortedAdjustments);
      if (hasChanges(changes)) {
        await brandActivityRepository.insert(tx, {
          brandId,
          actor,
          action: BrandActivityAction.STOCK_ADJUSTED,
          target: { type: BRAND_ACTIVITY_TARGET_TYPE.PRODUCT, id: productId },
          changes,
        });
      }
      return sizes;
    });
  },
};
