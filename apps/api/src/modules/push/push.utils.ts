import { PUSH_SERVICE_HOSTNAME_SUFFIXES, PUSH_SERVICE_HOSTNAMES } from "./push.constants.js";

const PLAIN_HOSTNAME_PATTERN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

const isKnownPushServiceHostname = (hostname: string): boolean =>
  PUSH_SERVICE_HOSTNAMES.has(hostname) ||
  PUSH_SERVICE_HOSTNAME_SUFFIXES.some((suffix) => hostname.endsWith(suffix));

export const isPushServiceEndpoint = (endpoint: string): boolean => {
  if (!URL.canParse(endpoint)) return false;

  const { hostname } = new URL(endpoint);
  const startsWithPlainHttpsOrigin = endpoint.startsWith(`https://${hostname}/`);

  return (
    startsWithPlainHttpsOrigin &&
    PLAIN_HOSTNAME_PATTERN.test(hostname) &&
    isKnownPushServiceHostname(hostname)
  );
};
