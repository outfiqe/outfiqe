import {
  BRAND_RETURN_STATUS,
  type BrandReturn,
  type BrandReturnLine,
} from "../api/brandReturnsSchemas";
import {
  AUTO_CONFIRMED_LABEL,
  BRAND_RETURN_STATUS_LABEL,
} from "../constants/brandReturns.constants";

const NO_UNITS = 0;

export const describeReturnLine = ({
  productName,
  sizeLabel,
  resellableQty,
  damagedQty,
}: BrandReturnLine): string =>
  [
    `${productName} · ${sizeLabel}`,
    resellableQty > NO_UNITS ? `${resellableQty} fine` : null,
    damagedQty > NO_UNITS ? `${damagedQty} damaged` : null,
  ]
    .filter(Boolean)
    .join(" · ");

export const describeReturnStatus = ({ status, isAutoConfirmed }: BrandReturn): string =>
  status === BRAND_RETURN_STATUS.CONFIRMED && isAutoConfirmed
    ? AUTO_CONFIRMED_LABEL
    : BRAND_RETURN_STATUS_LABEL[status];

export const isAwaitingBrandConfirmation = ({ status }: BrandReturn): boolean =>
  status === BRAND_RETURN_STATUS.DROPPED_OFF;
