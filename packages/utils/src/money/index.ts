export const BASIS_POINTS_PER_PERCENT = 100;
export const BASIS_POINTS_PER_WHOLE = BASIS_POINTS_PER_PERCENT * 100;

const THOUSANDS_GROUPING_LOCALE = "en-US";
const MAX_RUPEE_DECIMALS = 2;

const rupeeNumberFormat = new Intl.NumberFormat(THOUSANDS_GROUPING_LOCALE, {
  maximumFractionDigits: MAX_RUPEE_DECIMALS,
});

export const formatRupeeAmount = (amount: number): string => rupeeNumberFormat.format(amount);

export const formatRupees = (amount: number): string => `Rs. ${formatRupeeAmount(amount)}`;
