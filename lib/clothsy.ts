import { createHmac, timingSafeEqual } from "node:crypto";
import {
  Clothsy,
  InsufficientCreditsError,
  AuthenticationError,
  RateLimitError,
  ValidationError,
  friendlyMessage,
} from "clothsy-ai";

const DEFAULT_TOKEN_TTL_SECONDS = 24 * 60 * 60;

function deriveTokenKey(secret: string) {
  return createHmac("sha256", secret)
    .update("rewear-studio-token-v2")
    .digest();
}

function signTokenPayload(
  tryOnId: string,
  ownerId: string,
  exp: number,
  secret: string,
) {
  return createHmac("sha256", deriveTokenKey(secret))
    .update(`${ownerId}:${tryOnId}:${exp}`)
    .digest("base64url");
}

export function createTryOnToken(
  tryOnId: string,
  ownerId: string,
  secret: string,
  ttlSeconds = DEFAULT_TOKEN_TTL_SECONDS,
  nowMs = Date.now(),
) {
  const exp = Math.floor(nowMs / 1000) + ttlSeconds;
  const sig = signTokenPayload(tryOnId, ownerId, exp, secret);
  return `${exp}.${sig}`;
}

export function verifyTryOnToken(
  tryOnId: string,
  ownerId: string,
  token: string,
  secret: string,
  nowMs = Date.now(),
) {
  if (!token) return false;
  const dot = token.indexOf(".");
  if (dot <= 0) return false;
  const expStr = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!/^\d+$/.test(expStr) || !sig) return false;
  const exp = Number(expStr);
  if (!Number.isSafeInteger(exp) || exp < Math.floor(nowMs / 1000)) {
    return false;
  }
  const expected = Buffer.from(
    signTokenPayload(tryOnId, ownerId, exp, secret),
  );
  const actual = Buffer.from(sig);
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

export function isSameOrigin(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }
  const hosts = [
    request.headers.get("host"),
    request.headers.get("x-forwarded-host")?.split(",")[0],
  ]
    .filter((value): value is string => Boolean(value))
    .map((value) => value.trim().toLowerCase());
  if (!hosts.length) {
    try {
      hosts.push(new URL(request.url).host.toLowerCase());
    } catch {
      return false;
    }
  }
  return hosts.includes(originHost);
}

export function createClothsyClient(
  apiKey: string,
  options?: { maxRetries?: number; fetch?: typeof fetch },
) {
  return new Clothsy({
    apiKey,
    maxRetries: options?.maxRetries,
    fetch: options?.fetch,
  });
}

export function mapClothsyError(error: unknown): {
  status: number;
  message: string;
  retryAfter?: number;
} {
  const message = friendlyMessage(error);
  if (error instanceof RateLimitError) {
    return { status: 429, message, retryAfter: error.retryAfter };
  }
  if (error instanceof ValidationError) {
    if (error.code === "NOT_FOUND") {
      return { status: 404, message: "That preview could not be found." };
    }
    const status =
      error.status && error.status >= 400 && error.status < 500
        ? error.status
        : 400;
    return {
      status: status === 403 || status === 405 ? 400 : status,
      message,
    };
  }
  if (
    error instanceof AuthenticationError ||
    error instanceof InsufficientCreditsError
  ) {
    return { status: 503, message };
  }
  return { status: 503, message };
}
