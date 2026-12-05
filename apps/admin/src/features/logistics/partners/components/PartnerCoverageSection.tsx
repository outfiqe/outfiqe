import { Button, Label, Select } from "@outfiqe/design-system";
import { useId, useState } from "react";

import { toPartnerRuleDrafts } from "../../delivery-coverage/utils/coverageRules.utils";
import type { DeliveryPartner } from "../api/partnersSchemas";
import { PartnerCoverageModal } from "./PartnerCoverageModal";

const NO_HUB_ACCOUNTS = 0;
const NO_RULES = 0;

type PartnerCoverageSectionProps = { partner: DeliveryPartner; canManage: boolean };

export const PartnerCoverageSection = ({ partner, canManage }: PartnerCoverageSectionProps) => {
  const [firstAccount] = partner.accounts;
  const [hubId, setHubId] = useState(firstAccount?.hubId ?? "");
  const [isEditing, setIsEditing] = useState(false);
  const hubSelectId = useId();

  const hubName = partner.accounts.find((account) => account.hubId === hubId)?.hubName ?? "";
  const hubRules = toPartnerRuleDrafts(partner.coverage, hubId);

  return (
    <section aria-labelledby="partner-coverage-heading" className="space-y-3">
      <h2 id="partner-coverage-heading" className="text-lg font-semibold text-foreground">
        Where they deliver
      </h2>
      {partner.accounts.length === NO_HUB_ACCOUNTS ? (
        <p className="text-sm text-muted-foreground">Add a hub account first.</p>
      ) : (
        <>
          <div className="max-w-xs">
            <Label htmlFor={hubSelectId}>From hub</Label>
            <Select
              id={hubSelectId}
              value={hubId}
              onChange={(event) => setHubId(event.target.value)}
            >
              {partner.accounts.map((account) => (
                <option key={account.hubId} value={account.hubId}>
                  {account.hubName}
                </option>
              ))}
            </Select>
          </div>
          {hubRules.length === NO_RULES ? (
            <p className="text-sm text-muted-foreground">
              No delivery places chosen from this hub yet.
            </p>
          ) : (
            <ul className="flex flex-wrap gap-1.5" aria-label="Delivery places">
              {hubRules.map(({ locationId, label, isExcluded, priority }) => (
                <li
                  key={locationId}
                  className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-foreground"
                >
                  {isExcluded ? `Not ${label}` : label} · priority {priority}
                </li>
              ))}
            </ul>
          )}
          {canManage && (
            <Button variant="outline" onClick={() => setIsEditing(true)}>
              Edit coverage
            </Button>
          )}
          {isEditing && (
            <PartnerCoverageModal
              key={hubId}
              partner={partner}
              hubId={hubId}
              hubName={hubName}
              onClose={() => setIsEditing(false)}
            />
          )}
        </>
      )}
    </section>
  );
};
