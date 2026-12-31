import { readFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { ClothsyError, friendlyMessage } from "clothsy-ai";
import { samples } from "../../../lib/catalog";
import {
  createClothsyClient,
  createTryOnToken,
  isSameOrigin,
  mapClothsyError,
  verifyTryOnToken,
} from "../../../lib/clothsy";
import {
  MAX_STUDIO_IMAGE_BYTES,
  validateImageBytes,
} from "../../../lib/studio";
import { isSafeHttpsUrl, logSecurityEvent } from "../../../lib/security";

export const maxDuration = 60;

const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const REQUEST_ID_RE = /^[A-Za-z0-9_-]{8,128}$/;
const TRYON_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

function json(body: object, status: number, headers: Record<string, string> = {}) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
}

function fail(status: number, error: string, headers?: Record<string, string>) {
  return json({ error }, status, headers);
}

async function authenticate(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.CLOTHSY_API_KEY;
  if (!url || !key || !secret) {
    return { error: fail(503, "Virtual Studio is unavailable.") };
  }
  const token = req.headers.get("authorization");
  if (!token?.startsWith("Bearer ")) {
    logSecurityEvent("auth_failed", {
      route: "/api/studio",
      status: 401,
      reason: "missing_bearer",
    });
    return { error: fail(401, "Sign in to use Virtual Studio.") };
  }
  const db = createClient(url, key, {
    global: { headers: { Authorization: token } },
    auth: { persistSession: false },
  });
  const { data } = await db.auth.getUser(token.slice(7));
  if (!data.user) {
    logSecurityEvent("auth_failed", {
      route: "/api/studio",
      status: 401,
      reason: "invalid_jwt",
    });
    return { error: fail(401, "Sign in to use Virtual Studio.") };
  }
  return { db, user: data.user, secret };
}

export async function POST(req: Request) {
  if (!isSameOrigin(req)) {
    logSecurityEvent("origin_rejected", { route: "/api/studio", status: 403 });
    return fail(403, "This request is not allowed.");
  }
  const auth = await authenticate(req);
  if ("error" in auth) return auth.error;
  const { db, user, secret } = auth;

  if (Number(req.headers.get("content-length") ?? 0) > 9_000_000) {
    return fail(413, "Images must be under 4 MB each.");
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail(400, "Invalid upload payload.");
  }

  if (form.get("adultConsent") !== "true") {
    return fail(400, "Adult verification and photo consent are required.");
  }

  const garmentId = form.get("garmentId");
  const requestId = form.get("requestId");
  const person = form.get("person");
  const personTryOnId = form.get("personTryOnId");
  const personTryOnToken = form.get("personTryOnToken");

  if (typeof garmentId !== "string" || !SAFE_ID_RE.test(garmentId)) {
    return fail(400, "Select a valid wardrobe garment.");
  }
  if (typeof requestId !== "string" || !REQUEST_ID_RE.test(requestId)) {
    return fail(400, "Refresh the page and try again.");
  }

  let personBytes: Uint8Array | null = null;
  let personType: "image/jpeg" | "image/png" | null = null;
  let chainedPersonUrl: string | null = null;

  if (person instanceof Blob && person.size > 0) {
    if (person.size > MAX_STUDIO_IMAGE_BYTES) {
      return fail(413, "Photo must be a JPEG or PNG under 4 MB.");
    }
    const bytes = new Uint8Array(await person.arrayBuffer());
    const detected = validateImageBytes(bytes);
    if (!detected) {
      return fail(415, "Photo must be a valid JPEG or PNG under 4 MB.");
    }
    personBytes = bytes;
    personType = detected;
  } else if (
    typeof personTryOnId === "string" &&
    TRYON_ID_RE.test(personTryOnId) &&
    typeof personTryOnToken === "string" &&
    personTryOnToken
  ) {
    if (!verifyTryOnToken(personTryOnId, user.id, personTryOnToken, secret)) {
      logSecurityEvent("authorization_denied", {
        route: "/api/studio",
        status: 403,
        userId: user.id,
        reason: "invalid_chain_token",
      });
      return fail(403, "You do not have access to layer onto that preview.");
    }
    try {
      const previous = await createClothsyClient(secret, {
        maxRetries: 0,
      }).tryons.retrieve(personTryOnId);
      if (previous.status !== "success" || !previous.resultUrl) {
        return fail(400, "Previous preview is not ready to layer.");
      }
      if (!isSafeHttpsUrl(previous.resultUrl)) {
        return fail(400, "Previous preview URL is invalid.");
      }
      chainedPersonUrl = previous.resultUrl;
    } catch (error) {
      const mapped = mapClothsyError(error);
      return fail(mapped.status, mapped.message);
    }
  } else {
    return fail(400, "Upload a photo to create a preview.");
  }

  let garmentBytes: Uint8Array | null = null;
  let garmentType: "image/jpeg" | "image/png" | null = null;
  let garmentTitle = "Garment";

  const isCandidate = form.get("isCandidate") === "true";
  const candidateTitle = form.get("garmentTitle");
  const sample = samples.find((item) => item.id === garmentId);
  if (sample) {
    garmentTitle = sample.name;
    try {
      const fileBytes = await readFile(
        path.join(process.cwd(), "public", sample.id + ".jpg"),
      );
      garmentBytes = new Uint8Array(fileBytes);
      garmentType = validateImageBytes(garmentBytes);
    } catch {
      return fail(404, "Selected sample garment could not be loaded.");
    }
  } else if (isCandidate) {
    const uploadedGarment = form.get("garment");
    if (
      !(uploadedGarment instanceof Blob) ||
      uploadedGarment.size === 0 ||
      uploadedGarment.size > MAX_STUDIO_IMAGE_BYTES
    ) {
      return fail(400, "Candidate garment must be a JPEG or PNG under 4 MB.");
    }
    const candidateBytes = new Uint8Array(await uploadedGarment.arrayBuffer());
    const detected = validateImageBytes(candidateBytes);
    if (!detected) {
      return fail(415, "Candidate garment must be a valid JPEG or PNG.");
    }
    garmentBytes = candidateBytes;
    garmentType = detected;
    garmentTitle =
      typeof candidateTitle === "string" && candidateTitle.trim()
        ? candidateTitle.trim().slice(0, 60)
        : "Potential purchase";
  } else {
    const { data: wardrobeRow, error: wardrobeErr } = await db
      .from("wardrobes")
      .select("data")
      .eq("owner", user.id)
      .maybeSingle();
    if (wardrobeErr) {
      return fail(503, "Could not verify wardrobe ownership.");
    }
    const items = (wardrobeRow?.data as { items?: unknown } | null)?.items;
    const owned = Array.isArray(items)
      ? items.find(
          (entry): entry is { id: string; name?: string } =>
            Boolean(entry) &&
            typeof entry === "object" &&
            (entry as { id?: unknown }).id === garmentId,
        )
      : undefined;
    if (!owned) {
      return fail(404, "Garment was not found in your wardrobe.");
    }
    garmentTitle =
      typeof owned.name === "string" && owned.name.trim()
        ? owned.name.trim()
        : "Wardrobe garment";

    const stored = await db.storage
      .from("garments")
      .download(user.id + "/" + garmentId);
    if (stored.data && stored.data.size <= MAX_STUDIO_IMAGE_BYTES) {
      const storedBytes = new Uint8Array(await stored.data.arrayBuffer());
      const detected = validateImageBytes(storedBytes);
      if (detected) {
        garmentBytes = storedBytes;
        garmentType = detected;
      }
    }

    if (!garmentBytes || !garmentType) {
      const uploadedGarment = form.get("garment");
      if (
        uploadedGarment instanceof Blob &&
        uploadedGarment.size > 0 &&
        uploadedGarment.size <= MAX_STUDIO_IMAGE_BYTES
      ) {
        const candidateBytes = new Uint8Array(await uploadedGarment.arrayBuffer());
        const detected = validateImageBytes(candidateBytes);
        if (detected) {
          garmentBytes = candidateBytes;
          garmentType = detected;
        }
      }
    }
  }

  if (!garmentBytes || !garmentType) {
    return fail(415, "Selected garment image must be a JPEG or PNG under 4 MB.");
  }

  if ((await db.rpc("reserve_ai")).data !== true) {
    logSecurityEvent("rate_limited", {
      route: "/api/studio",
      status: 429,
      userId: user.id,
    });
    return fail(429, "Rate limit reached. Please wait a minute and try again.");
  }

  try {
    const clothsy = createClothsyClient(secret);
    const garmentUpload = await clothsy.images.upload(garmentBytes, {
      contentType: garmentType,
      filename: garmentType === "image/png" ? "garment.png" : "garment.jpg",
    });
    const personSource = chainedPersonUrl
      ? { url: chainedPersonUrl }
      : {
          imageId: (
            await clothsy.images.upload(personBytes!, {
              contentType: personType!,
              filename: personType === "image/png" ? "person.png" : "person.jpg",
            })
          ).id,
        };

    const created = await clothsy.tryons.create({
      person: personSource,
      garment: { imageId: garmentUpload.id },
      title: garmentTitle.slice(0, 120),
      consent: true,
      idempotencyKey: requestId,
    });

    logSecurityEvent("studio_job_created", {
      route: "/api/studio",
      status: 202,
      userId: user.id,
    });
    return json(
      {
        id: created.id,
        token: createTryOnToken(created.id, user.id, secret),
        status: created.status,
      },
      202,
    );
  } catch (error) {
    const mapped = mapClothsyError(error);
    logSecurityEvent("upstream_error", {
      route: "/api/studio",
      status: mapped.status,
      userId: user.id,
      reason: error instanceof ClothsyError ? error.code : "UNKNOWN",
    });
    return fail(
      mapped.status,
      mapped.message,
      mapped.retryAfter !== undefined
        ? { "Retry-After": String(mapped.retryAfter) }
        : undefined,
    );
  }
}

export async function GET(req: Request) {
  if (!isSameOrigin(req)) {
    logSecurityEvent("origin_rejected", { route: "/api/studio", status: 403 });
    return fail(403, "This request is not allowed.");
  }
  const auth = await authenticate(req);
  if ("error" in auth) return auth.error;
  const { user, secret } = auth;

  const params = new URL(req.url).searchParams;
  const id = params.get("id");
  const token = params.get("token");

  if (!id || !TRYON_ID_RE.test(id) || !token) {
    return fail(400, "A valid try-on identifier is required.");
  }
  if (!verifyTryOnToken(id, user.id, token, secret)) {
    logSecurityEvent("authorization_denied", {
      route: "/api/studio",
      status: 403,
      userId: user.id,
      reason: "invalid_poll_token",
    });
    return fail(403, "You do not have access to this preview.");
  }

  try {
    const tryOn = await createClothsyClient(secret, {
      maxRetries: 0,
    }).tryons.retrieve(id);
    const safeResultUrl =
      tryOn.resultUrl && isSafeHttpsUrl(tryOn.resultUrl)
        ? tryOn.resultUrl
        : null;
    const message =
      tryOn.status === "failed"
        ? tryOn.message ||
          friendlyMessage(new ClothsyError("", { code: "TRYON_FAILED" }))
        : undefined;
    return json(
      {
        id: tryOn.id,
        status: tryOn.status,
        resultUrl: safeResultUrl,
        message,
      },
      200,
    );
  } catch (error) {
    const mapped = mapClothsyError(error);
    logSecurityEvent("upstream_error", {
      route: "/api/studio",
      status: mapped.status,
      userId: user.id,
      reason: error instanceof ClothsyError ? error.code : "UNKNOWN",
    });
    return fail(
      mapped.status,
      mapped.message,
      mapped.retryAfter !== undefined
        ? { "Retry-After": String(mapped.retryAfter) }
        : undefined,
    );
  }
}
