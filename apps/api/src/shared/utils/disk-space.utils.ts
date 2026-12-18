import { statfs } from "node:fs/promises";

import { BYTES_PER_MEGABYTE } from "#constants/request-limits.constants.js";

export const readFreeDiskMegabytes = async (directory: string): Promise<number> => {
  const { bavail, bsize } = await statfs(directory);
  return Math.floor((bavail * bsize) / BYTES_PER_MEGABYTE);
};
