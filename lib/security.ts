import { createHash } from "node:crypto";

export type SecurityEventType =
  | "auth_failed"
  | "origin_rejected"
  | "validation_failed"
  | "rate_limited"
  | "authorization_denied"
  | "upstream_error"
  | "ai_request_ok"
  | "studio_job_created";

const PRIVATE_HOST_RE =
  /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|\[::1\])$/i;

export function hashActor(userId: string): string {
  return createHash("sha256").update(userId).digest("hex").slice(0, 12);
}

/**
 * Emits structured JSON security telemetry without secrets, tokens, emails, or media.
 */
export function logSecurityEvent(
  event: SecurityEventType,
  meta: {
    route: string;
    status: number;
    userId?: string;
    reason?: string;
  },
) {
  const entry = {
    ts: new Date().toISOString(),
    level: meta.status >= 400 ? "warn" : "info",
    event,
    route: meta.route,
    status: meta.status,
    actor: meta.userId ? hashActor(meta.userId) : "anonymous",
    ...(meta.reason ? { reason: meta.reason } : {}),
  };
  if (meta.status >= 400) {
    console.warn("[security]", JSON.stringify(entry));
  } else {
    console.info("[security]", JSON.stringify(entry));
  }
}

/**
 * Validates that an external URL is HTTPS with no embedded credentials or local/private host.
 */
export function isSafeHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    if (PRIVATE_HOST_RE.test(parsed.hostname)) return false;
    if (parsed.hostname.endsWith(".local")) return false;
    return true;
  } catch {
    return false;
  }
}
