export type HubPickupRule = {
  hubId: string;
  hubCreatedAt: Date;
  locationId: string;
  isExcluded: boolean;
};

export type CoveragePartner = {
  id: string;
  name: string;
  adapterKey: string;
  isActive: boolean;
  supportsCod: boolean;
  activeAccounts: { id: string; hubId: string }[];
};

export type PartnerCoverageRule = {
  partner: CoveragePartner;
  hubId: string;
  locationId: string;
  isExcluded: boolean;
  priority: number;
  createdAt: Date;
};

export type PartnerChoice = {
  partner: { id: string; name: string; adapterKey: string; accounts: { id: string }[] };
};

export type DeliveringHubSets = {
  hubIdsDelivering: Set<string>;
  hubIdsCollectingCash: Set<string>;
};

export type AreaService = {
  isServed: boolean;
  canCollectCash: boolean;
};
