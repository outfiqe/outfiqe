const MASKED_REMAINDER = "***";
const MALFORMED_ADDRESS_PLACEHOLDER = "[invalid email]";
const DOMAIN_SEPARATOR = "@";
const VISIBLE_LOCAL_PART_LENGTH = 1;

export const maskEmailAddress = (emailAddress: string): string => {
  const separatorIndex = emailAddress.lastIndexOf(DOMAIN_SEPARATOR);
  const hasLocalPartAndDomain = separatorIndex > 0 && separatorIndex < emailAddress.length - 1;
  if (!hasLocalPartAndDomain) return MALFORMED_ADDRESS_PLACEHOLDER;

  const localPart = emailAddress.slice(0, separatorIndex);
  const domain = emailAddress.slice(separatorIndex + 1);
  return `${localPart.slice(0, VISIBLE_LOCAL_PART_LENGTH)}${MASKED_REMAINDER}${DOMAIN_SEPARATOR}${domain}`;
};
