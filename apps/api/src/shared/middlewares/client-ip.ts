import type { IncomingHttpHeaders } from "node:http";
import { isIP } from "node:net";

import type { NextFunction, Request, Response } from "express";

import { env } from "#config/env.config.js";
import { isSameSecretValue } from "#lib/secret-compare.utils.js";

export const TRUSTED_PROXY_HOPS = 1;

const ORIGIN_SECRET_HEADER = "x-origin-secret";
const VISITOR_IP_HEADER = "x-vercel-forwarded-for";
const FORWARDED_FOR_HEADER = "x-forwarded-for";
const ADDRESS_LIST_SEPARATOR = ",";
const NOT_AN_IP_ADDRESS = 0;

type HandshakeAddressSource = { headers: IncomingHttpHeaders; address: string };

const readHeader = (headers: IncomingHttpHeaders, headerName: string): string | undefined => {
  const headerValue = headers[headerName];
  return Array.isArray(headerValue) ? headerValue.join(ADDRESS_LIST_SEPARATOR) : headerValue;
};

const readAddressList = (headers: IncomingHttpHeaders, headerName: string): string[] =>
  (readHeader(headers, headerName) ?? "")
    .split(ADDRESS_LIST_SEPARATOR)
    .map((address) => address.trim());

const toIpAddress = (address: string | undefined): string | undefined =>
  address && isIP(address) !== NOT_AN_IP_ADDRESS ? address : undefined;

const isRequestFromOurEdge = (headers: IncomingHttpHeaders): boolean => {
  const { ORIGIN_SECRET: originSecret } = env;
  const receivedSecret = readHeader(headers, ORIGIN_SECRET_HEADER);
  if (!originSecret || !receivedSecret) return false;
  return isSameSecretValue(originSecret, receivedSecret);
};

const readEdgeVisitorIp = (headers: IncomingHttpHeaders): string | undefined => {
  if (!isRequestFromOurEdge(headers)) return undefined;
  const [firstAddress] = readAddressList(headers, VISITOR_IP_HEADER);
  return toIpAddress(firstAddress);
};

const readProxiedPeerIp = (headers: IncomingHttpHeaders): string | undefined =>
  toIpAddress(readAddressList(headers, FORWARDED_FOR_HEADER).at(-TRUSTED_PROXY_HOPS));

export const resolveHandshakeClientIp = ({ headers, address }: HandshakeAddressSource): string =>
  readEdgeVisitorIp(headers) ?? readProxiedPeerIp(headers) ?? address;

export const resolveClientIp = (req: Request, _res: Response, next: NextFunction) => {
  const visitorIp = readEdgeVisitorIp(req.headers);
  if (visitorIp) Object.defineProperty(req, "ip", { value: visitorIp });
  next();
};
