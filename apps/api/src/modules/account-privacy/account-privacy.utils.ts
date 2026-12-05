import { DATA_EXPORT_COLLECTION_LIMIT } from "./account-privacy.constants.js";

export const createCollectionCapper = (limit: number = DATA_EXPORT_COLLECTION_LIMIT) => {
  const truncatedCollections: string[] = [];

  const capCollection = <Row>(name: string, rows: Row[]): Row[] => {
    if (rows.length > limit) truncatedCollections.push(name);
    return rows.slice(0, limit);
  };

  return { capCollection, truncatedCollections };
};
