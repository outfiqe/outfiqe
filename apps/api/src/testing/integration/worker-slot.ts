import { setTimeout as waitFor } from "node:timers/promises";

import { Client } from "pg";

import { poolIdsInClaimOrder, workerDatabaseUrl } from "./worker-pool.js";

const WORKER_SLOT_LOCK_KEY = 7_204_301;
const SLOT_RETRY_DELAY_MS = 100;
const SLOT_CLAIM_TIMEOUT_MS = 60_000;

let heldSlotConnection: Client | undefined;

const tryClaimSlot = async (
  baseDatabaseUrl: string,
  poolId: number,
): Promise<Client | undefined> => {
  const slotConnection = new Client({
    connectionString: workerDatabaseUrl(baseDatabaseUrl, poolId),
  });
  await slotConnection.connect();
  const { rows } = await slotConnection.query<{ claimed: boolean }>(
    "SELECT pg_try_advisory_lock($1) AS claimed",
    [WORKER_SLOT_LOCK_KEY],
  );
  if (rows[0]?.claimed) return slotConnection;

  await slotConnection.end();
  return undefined;
};

export const claimWorkerSlot = async (
  baseDatabaseUrl: string,
  preferredPoolId: number,
): Promise<number> => {
  const claimOrder = poolIdsInClaimOrder(preferredPoolId);
  const giveUpAt = Date.now() + SLOT_CLAIM_TIMEOUT_MS;

  while (Date.now() < giveUpAt) {
    for (const poolId of claimOrder) {
      const slotConnection = await tryClaimSlot(baseDatabaseUrl, poolId);
      if (slotConnection) {
        heldSlotConnection = slotConnection;
        return poolId;
      }
    }
    await waitFor(SLOT_RETRY_DELAY_MS);
  }

  throw new Error(
    `No integration worker database came free within ${SLOT_CLAIM_TIMEOUT_MS}ms. ` +
      "Every outfiqe_test_db_wN is still held by another test worker.",
  );
};

export const releaseWorkerSlot = async (): Promise<void> => {
  const slotConnection = heldSlotConnection;
  heldSlotConnection = undefined;
  await slotConnection?.end();
};
