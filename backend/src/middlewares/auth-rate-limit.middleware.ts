import { BlockList, isIP } from "node:net";
import type { Request } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { env } from "../config";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_TRACKED_CLIENT_IPS = 10_000;
const OVERFLOW_RATE_LIMIT_KEY = "__auth_rate_limit_overflow__";
const trackedClientIps = new Map<string, number>();

type RateLimitRequest = {
  get(name: string): string | undefined;
  socket: Pick<Request["socket"], "remoteAddress">;
};

const parseTrustedProxyCidrs = (value: string) => {
  const trustedProxies = new BlockList();

  for (const cidr of value
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)) {
    const [address, prefixValue, ...extraParts] = cidr.split("/");
    const family = address ? isIP(address) : 0;
    const prefix = Number(prefixValue);
    const maxPrefix = family === 4 ? 32 : family === 6 ? 128 : 0;

    if (
      extraParts.length > 0 ||
      !family ||
      !prefixValue ||
      !/^\d+$/.test(prefixValue) ||
      prefix < 1 ||
      prefix > maxPrefix
    ) {
      throw new Error(
        "TRUSTED_PROXY_CIDRS must contain valid IPv4 or IPv6 CIDRs",
      );
    }

    trustedProxies.addSubnet(address, prefix, family === 4 ? "ipv4" : "ipv6");
  }

  return trustedProxies;
};

const trustedProxyCidrs = parseTrustedProxyCidrs(env.TRUSTED_PROXY_CIDRS);

const cleanupInterval = setInterval(() => {
  const now = Date.now();
  for (const [key, expiresAt] of trackedClientIps) {
    if (expiresAt <= now) trackedClientIps.delete(key);
  }
}, 60_000);
cleanupInterval.unref();

const normalizeSocketAddress = (address: string) => {
  const mappedIpv4 = address.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i);
  return mappedIpv4?.[1] ?? address;
};

export const createRateLimitKeyGenerator =
  (trustedProxies: BlockList) => (req: RateLimitRequest) => {
    const remoteAddress = req.socket.remoteAddress;
    const normalizedRemoteAddress = remoteAddress
      ? normalizeSocketAddress(remoteAddress)
      : undefined;
    const remoteFamily = normalizedRemoteAddress
      ? isIP(normalizedRemoteAddress)
      : 0;
    const isTrustedProxy =
      normalizedRemoteAddress !== undefined &&
      remoteFamily !== 0 &&
      trustedProxies.check(
        normalizedRemoteAddress,
        remoteFamily === 4 ? "ipv4" : "ipv6",
      );
    const railwayClientIp = req.get("x-real-ip");
    const clientIp =
      isTrustedProxy && railwayClientIp && isIP(railwayClientIp)
        ? railwayClientIp
        : remoteAddress;

    const key = clientIp ? ipKeyGenerator(clientIp, 56) : "unknown";
    const now = Date.now();

    if (trackedClientIps.has(key)) {
      trackedClientIps.set(key, now + WINDOW_MS);
      return key;
    }

    if (trackedClientIps.size >= MAX_TRACKED_CLIENT_IPS) {
      return OVERFLOW_RATE_LIMIT_KEY;
    }

    trackedClientIps.set(key, now + WINDOW_MS);
    return key;
  };

export const getRateLimitKey = createRateLimitKeyGenerator(trustedProxyCidrs);

const AUTH_RATE_LIMIT_RESPONSE = {
  success: false,
  message: "Too many authentication requests. Please try again later.",
} as const;

export const createAuthRateLimiters = (
  keyGenerator: (req: Request) => string = getRateLimitKey,
) => {
  const sharedOptions = {
    standardHeaders: "draft-8" as const,
    legacyHeaders: false,
    keyGenerator,
    message: AUTH_RATE_LIMIT_RESPONSE,
  };

  return {
    loginRateLimiter: rateLimit({
      ...sharedOptions,
      windowMs: WINDOW_MS,
      limit: 60,
      identifier: "auth-login",
      skipSuccessfulRequests: true,
    }),
    refreshTokenRateLimiter: rateLimit({
      ...sharedOptions,
      windowMs: WINDOW_MS,
      limit: 120,
      identifier: "auth-refresh",
    }),
  };
};

export const { loginRateLimiter, refreshTokenRateLimiter } =
  createAuthRateLimiters();
