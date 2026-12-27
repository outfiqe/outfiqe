import { Button } from "@outfiqe/design-system";
import { formatDateTime, formatOrderReference } from "@outfiqe/utils";

import { StatusBadge } from "../record-list/StatusBadge";
import { RETURN_SOURCE_LABEL } from "./brandDashboard.constants";
import type { BrandPlatformComponents, BrandReturnRowReturn } from "./brandDashboard.types";
import { describeReturnLine, describeReturnStatus } from "./brandDashboard.utils";
import { BrandListRow } from "./BrandListRow";

type BrandReturnRowProps = BrandPlatformComponents & {
  brandReturn: BrandReturnRowReturn;
  href?: string;
  isConfirming: boolean;
  onConfirm: () => void;
};

export const BrandReturnRow = ({
  brandReturn,
  href,
  isConfirming,
  onConfirm,
  ...platformComponents
}: BrandReturnRowProps) => {
  const { orderId, source, status, lines, droppedOffAt } = brandReturn;
  const [firstLine] = lines;

  return (
    <BrandListRow
      {...platformComponents}
      href={href}
      imageUrl={firstLine?.imageUrl ?? null}
      title={lines.map(({ productName }) => productName).join(", ")}
      details={
        <>
          {lines.map((line, lineIndex) => (
            <span key={lineIndex} className="block">
              {lines.length > 1 ? `${line.productName} · ` : ""}
              {describeReturnLine(line)}
            </span>
          ))}
          <span className="block">
            Order {formatOrderReference(orderId)} · {RETURN_SOURCE_LABEL[source]}
          </span>
          {droppedOffAt && (
            <span className="block">
              Handed over <time dateTime={droppedOffAt}>{formatDateTime(droppedOffAt)}</time>
            </span>
          )}
        </>
      }
      trailing={<StatusBadge {...describeReturnStatus(brandReturn)} />}
      actions={
        status === "DROPPED_OFF" && (
          <Button size="sm" isLoading={isConfirming} onClick={onConfirm}>
            Confirm received
          </Button>
        )
      }
    />
  );
};
