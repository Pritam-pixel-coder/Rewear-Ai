export const MAX_STUDIO_IMAGE_BYTES = 4 * 1024 * 1024;
export const MAX_STUDIO_EDGE_PX = 1600;

export const STUDIO_CAPABILITIES = {
  maxImageBytes: MAX_STUDIO_IMAGE_BYTES,
  acceptedMimeTypes: ["image/jpeg", "image/png"] as const,
  maxEdgePx: MAX_STUDIO_EDGE_PX,
  multiGarmentLayering: false,
  providerDeletion: false,
  autoExpiryHours: 24,
  fitGuarantee: false,
} as const;

export type StudioStatus =
  | "Ready"
  | "Preparing"
  | "Uploading"
  | "Processing"
  | "Complete"
  | "Failed";

export type SavedLook = {
  id: string;
  garmentId: string;
  garmentName: string;
  garmentSrc: string;
  isSample: boolean;
  personSrc: string;
  resultUrl: string;
  createdAt: string;
  expiresAt: string;
};

export type TryOnJob = {
  id: string;
  token: string;
};

export type TryOnResult = {
  id: string;
  status: "pending" | "success" | "failed";
  resultUrl: string | null;
  message?: string;
};

export type SubmitTryOnInput = {
  garmentId: string;
  garmentTitle?: string;
  isCandidate?: boolean;
  person?: Blob;
  personJob?: TryOnJob;
  garment?: Blob;
  adultConsent: boolean;
  accessToken: string;
  requestId: string;
};

export interface StudioProvider {
  readonly mode: "live";
  readonly capabilities: typeof STUDIO_CAPABILITIES;
  submit(input: SubmitTryOnInput, signal: AbortSignal): Promise<TryOnJob>;
  status(
    job: TryOnJob,
    accessToken: string,
    signal: AbortSignal,
  ): Promise<TryOnResult>;
}

const FIT_ORDER: Record<string, number> = {
  Bottoms: 0,
  Tops: 1,
  Outerwear: 2,
  Shoes: 3,
  Accessories: 4,
};

export function orderFitPieces<T extends { category: string }>(
  items: readonly T[],
): T[] {
  return [...items].sort(
    (a, b) => (FIT_ORDER[a.category] ?? 5) - (FIT_ORDER[b.category] ?? 5),
  );
}

export function parseFitIds(search: string): string[] {
  const params = new URLSearchParams(search);
  const itemsParam = params.get("items");
  if (itemsParam) {
    return [
      ...new Set(
        itemsParam
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean),
      ),
    ];
  }
  const single = params.get("item") ?? params.get("top");
  return single?.trim() ? [single.trim()] : [];
}

export function validateImageBytes(
  bytes: Uint8Array,
): "image/jpeg" | "image/png" | null {
  if (!bytes.length || bytes.length > MAX_STUDIO_IMAGE_BYTES) return null;
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  return null;
}

export function looksStorageKey(owner: string) {
  return "rewear.studio.looks.v1." + (owner || "local");
}

export function candidateStorageKey(owner: string) {
  return "rewear.studio.candidate.v1." + (owner || "local");
}

export function isExpiredLook(expiresAt: string, now = Date.now()) {
  const ts = Date.parse(expiresAt);
  return Number.isNaN(ts) || ts <= now;
}

export async function preparePhotoBlob(
  source: Blob | string,
  signal?: AbortSignal,
): Promise<Blob> {
  signal?.throwIfAborted();
  let inputBlob: Blob;
  if (typeof source === "string") {
    const res = await fetch(source, { signal });
    if (!res.ok) throw new Error("Could not read garment image.");
    inputBlob = await res.blob();
  } else {
    inputBlob = source;
  }
  signal?.throwIfAborted();

  if (
    typeof createImageBitmap === "function" &&
    typeof document !== "undefined"
  ) {
    try {
      const bitmap = await createImageBitmap(inputBlob, {
        imageOrientation: "from-image",
      });
      try {
        const scale = Math.min(
          1,
          MAX_STUDIO_EDGE_PX / Math.max(bitmap.width, bitmap.height),
        );
        const width = Math.max(1, Math.round(bitmap.width * scale));
        const height = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#fcfbf8";
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(bitmap, 0, 0, width, height);
          for (const quality of [0.88, 0.72]) {
            const encoded = await new Promise<Blob | null>((resolve) =>
              canvas.toBlob(resolve, "image/jpeg", quality),
            );
            if (
              encoded &&
              encoded.size > 0 &&
              encoded.size <= MAX_STUDIO_IMAGE_BYTES
            ) {
              return encoded;
            }
          }
        }
      } finally {
        bitmap.close();
      }
    } catch {
      // Fall back to byte validation when browser decode is unavailable.
    }
  }

  const bytes = new Uint8Array(await inputBlob.slice(0, 12).arrayBuffer());
  const detected =
    inputBlob.size <= MAX_STUDIO_IMAGE_BYTES ? validateImageBytes(bytes) : null;
  if (!detected) {
    throw new Error("Choose a JPEG or PNG photo under 4 MB.");
  }
  return inputBlob.type === detected
    ? inputBlob
    : new Blob([inputBlob], { type: detected });
}

class StudioRequestError extends Error {
  readonly retryable: boolean;
  readonly retryAfterMs?: number;
  constructor(message: string, retryable = false, retryAfterMs?: number) {
    super(message);
    this.retryable = retryable;
    this.retryAfterMs = retryAfterMs;
  }
}

async function readErrorMessage(res: Response, fallback: string) {
  try {
    const body = (await res.json()) as { error?: unknown; message?: unknown };
    if (typeof body.error === "string" && body.error) return body.error;
    if (typeof body.message === "string" && body.message) return body.message;
  } catch {
    // ignore invalid JSON
  }
  return fallback;
}

export const clothsyProvider: StudioProvider = {
  mode: "live",
  capabilities: STUDIO_CAPABILITIES,
  async submit(input, signal) {
    if (!input.adultConsent) {
      throw new Error("Adult confirmation and photo consent are required.");
    }
    if (!input.person && !input.personJob) {
      throw new Error("Upload a photo before creating a preview.");
    }
    const form = new FormData();
    form.append("garmentId", input.garmentId);
    if (input.person) {
      form.append(
        "person",
        input.person,
        input.person.type === "image/png" ? "person.png" : "person.jpg",
      );
    } else if (input.personJob) {
      form.append("personTryOnId", input.personJob.id);
      form.append("personTryOnToken", input.personJob.token);
    }
    if (input.garment) {
      form.append(
        "garment",
        input.garment,
        input.garment.type === "image/png" ? "garment.png" : "garment.jpg",
      );
    }
    if (input.isCandidate) {
      form.append("isCandidate", "true");
      if (input.garmentTitle) {
        form.append("garmentTitle", input.garmentTitle.slice(0, 60));
      }
    }
    form.append("adultConsent", "true");
    form.append("requestId", input.requestId);

    const res = await fetch("/api/studio", {
      method: "POST",
      headers: { Authorization: "Bearer " + input.accessToken },
      body: form,
      signal,
      credentials: "same-origin",
    });
    if (!res.ok) {
      throw new StudioRequestError(
        await readErrorMessage(
          res,
          "Virtual try-on could not be started. Please try again.",
        ),
        res.status === 429 || res.status >= 500,
      );
    }
    const data = (await res.json()) as { id?: unknown; token?: unknown };
    if (typeof data.id !== "string" || typeof data.token !== "string") {
      throw new Error("Invalid response from Virtual Studio.");
    }
    return { id: data.id, token: data.token };
  },
  async status(job, accessToken, signal) {
    const query = new URLSearchParams({ id: job.id, token: job.token });
    const res = await fetch("/api/studio?" + query.toString(), {
      method: "GET",
      headers: { Authorization: "Bearer " + accessToken },
      signal,
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!res.ok) {
      const retryAfter = Number(res.headers.get("retry-after"));
      const retryAfterMs =
        Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter, 30) * 1000
          : undefined;
      throw new StudioRequestError(
        await readErrorMessage(
          res,
          "Could not check try-on status. Please try again.",
        ),
        res.status === 429 || res.status >= 500,
        retryAfterMs,
      );
    }
    return (await res.json()) as TryOnResult;
  },
};

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

export async function runTryOn(
  provider: StudioProvider,
  input: SubmitTryOnInput,
  signal: AbortSignal,
  onStage: (stage: "Uploading" | "Processing") => void,
  options: { intervalMs?: number; timeoutMs?: number } = {},
): Promise<{ job: TryOnJob; resultUrl: string }> {
  const intervalMs = options.intervalMs ?? 2500;
  const timeoutMs = options.timeoutMs ?? 180_000;
  onStage("Uploading");
  const job = await provider.submit(input, signal);
  onStage("Processing");
  const deadline = Date.now() + timeoutMs;

  for (;;) {
    await wait(intervalMs, signal);
    let current: TryOnResult;
    try {
      current = await provider.status(job, input.accessToken, signal);
    } catch (err) {
      if (signal.aborted) throw err;
      if (!(err instanceof StudioRequestError) || !err.retryable) throw err;
      const delay = err.retryAfterMs ?? intervalMs;
      if (Date.now() + delay >= deadline) {
        throw new Error(
          "This preview is taking longer than expected. Please try again.",
        );
      }
      await wait(delay, signal);
      continue;
    }

    if (current.status === "success" && current.resultUrl) {
      return { job, resultUrl: current.resultUrl };
    }
    if (current.status === "failed") {
      throw new Error(
        current.message ||
          "We could not create this preview. Try a clearer photo or different piece.",
      );
    }
    if (Date.now() >= deadline) {
      throw new Error(
        "This preview is taking longer than expected. Please try again.",
      );
    }
  }
}

export type FitSequenceStep = {
  garmentId: string;
  garmentName: string;
  job: TryOnJob;
  resultUrl: string;
};

export async function runFitSequence(
  provider: StudioProvider,
  params: {
    items: readonly {
      id: string;
      name: string;
      isCandidate?: boolean;
      garment?: Blob;
    }[];
    person: Blob;
    adultConsent: boolean;
    accessToken: string;
    createRequestId?: () => string;
  },
  signal: AbortSignal,
  callbacks: {
    onStage: (info: {
      index: number;
      total: number;
      garmentName: string;
      stage: "Uploading" | "Processing";
    }) => void;
    onStepComplete: (step: FitSequenceStep) => void;
  },
  options: { intervalMs?: number; timeoutMs?: number } = {},
): Promise<FitSequenceStep[]> {
  const completed: FitSequenceStep[] = [];
  let previousJob: TryOnJob | undefined;
  const nextId = params.createRequestId ?? (() => crypto.randomUUID());

  for (let i = 0; i < params.items.length; i++) {
    signal.throwIfAborted();
    const item = params.items[i];
    const outcome = await runTryOn(
      provider,
      {
        garmentId: item.id,
        garmentTitle: item.isCandidate ? item.name : undefined,
        isCandidate: item.isCandidate,
        person: previousJob ? undefined : params.person,
        personJob: previousJob,
        garment: item.garment,
        adultConsent: params.adultConsent,
        accessToken: params.accessToken,
        requestId: nextId(),
      },
      signal,
      (stage) =>
        callbacks.onStage({
          index: i,
          total: params.items.length,
          garmentName: item.name,
          stage,
        }),
      options,
    );
    const step: FitSequenceStep = {
      garmentId: item.id,
      garmentName: item.name,
      job: outcome.job,
      resultUrl: outcome.resultUrl,
    };
    completed.push(step);
    previousJob = outcome.job;
    callbacks.onStepComplete(step);
  }

  return completed;
}
