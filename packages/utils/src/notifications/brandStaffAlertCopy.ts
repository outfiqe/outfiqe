import { formatRupees } from "../money";

export const BRAND_STAFF_CHANGE = {
  JOINED: "JOINED",
  REACTIVATED: "REACTIVATED",
  DEACTIVATED: "DEACTIVATED",
  ROLE_CHANGED: "ROLE_CHANGED",
} as const;

export type BrandStaffChangeKind = (typeof BRAND_STAFF_CHANGE)[keyof typeof BRAND_STAFF_CHANGE];

const BRAND_STAFF_CHANGE_KINDS: readonly BrandStaffChangeKind[] = Object.values(BRAND_STAFF_CHANGE);

export const isBrandStaffChangeKind = (value: unknown): value is BrandStaffChangeKind =>
  BRAND_STAFF_CHANGE_KINDS.some((changeKind) => changeKind === value);

type BrandStaffChangeCopyInput = {
  change: BrandStaffChangeKind;
  memberName: string | undefined;
  actorName: string | undefined;
  roleName: string | null | undefined;
};

type StaffPriceDropCopyInput = {
  staffName: string | undefined;
  productName: string | undefined;
  priceFrom: number | undefined;
  priceTo: number | undefined;
};

const formatPriceOr = (missingLabel: string, price: number | undefined): string =>
  price === undefined ? missingLabel : formatRupees(price);

export const describeBrandStaffChange = ({
  change,
  memberName = "A staff member",
  actorName = "Someone",
  roleName,
}: BrandStaffChangeCopyInput): string => {
  switch (change) {
    case "JOINED":
      return `${memberName} joined your brand's staff`;
    case "REACTIVATED":
      return `${actorName} reactivated ${memberName}'s staff access`;
    case "DEACTIVATED":
      return `${actorName} deactivated ${memberName}'s staff access`;
    case "ROLE_CHANGED":
      return roleName
        ? `${actorName} changed ${memberName}'s staff role to ${roleName}`
        : `${actorName} changed ${memberName}'s staff role`;
    default: {
      const unhandledBrandStaffChange: never = change;
      throw new Error(`Unhandled brand staff change: ${unhandledBrandStaffChange}`);
    }
  }
};

export const describeStaffPriceDrop = ({
  staffName = "A staff member",
  productName = "a product",
  priceFrom,
  priceTo,
}: StaffPriceDropCopyInput): string =>
  `${staffName} lowered ${productName} from ${formatPriceOr("its previous price", priceFrom)} to ${formatPriceOr("a lower price", priceTo)}`;
