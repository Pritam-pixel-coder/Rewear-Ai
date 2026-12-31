"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { get, set } from "idb-keyval";
import {
  Bookmark,
  Check,
  Columns2,
  Layers,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { samples, type Piece } from "../lib/catalog";
import { db, useLibrary } from "../lib/library";
import {
  STUDIO_CAPABILITIES,
  candidateStorageKey,
  clothsyProvider,
  isExpiredLook,
  looksStorageKey,
  orderFitPieces,
  parseFitIds,
  preparePhotoBlob,
  runFitSequence,
  runTryOn,
  type FitSequenceStep,
  type SavedLook,
  type StudioStatus,
  type TryOnJob,
} from "../lib/studio";
import { Button } from "./ui/button";

const sampleIds = new Set(samples.map((item) => item.id));

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read image."));
    reader.readAsDataURL(blob);
  });
}

export default function Studio() {
  const consentId = useId();
  const { pieces, owner, ready, error: libraryError } = useLibrary();
  const [candidatePiece, setCandidatePiece] = useState<Piece | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [fitIds, setFitIds] = useState<string[]>([]);
  const [combineMode, setCombineMode] = useState(false);
  const [hasRecommendedFit, setHasRecommendedFit] = useState(false);
  const [scope, setScope] = useState<"fit" | "all">("all");
  const [personBlob, setPersonBlob] = useState<Blob | null>(null);
  const [personSrc, setPersonSrc] = useState("");
  const [adultConsent, setAdultConsent] = useState(false);
  const [status, setStatus] = useState<StudioStatus>("Ready");
  const [progressLabel, setProgressLabel] = useState("");
  const [resultUrl, setResultUrl] = useState("");
  const [resultGarmentId, setResultGarmentId] = useState("");
  const [activeJob, setActiveJob] = useState<TryOnJob | null>(null);
  const [fitSteps, setFitSteps] = useState<FitSequenceStep[]>([]);
  const [compare, setCompare] = useState(false);
  const [saved, setSaved] = useState<SavedLook[]>([]);
  const [error, setError] = useState("");
  const [storageWarning, setStorageWarning] = useState("");

  const active = useRef<AbortController | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const initializedQuery = useRef(false);
  const personUrlRef = useRef("");

  const storageKey = useMemo(() => looksStorageKey(owner), [owner]);
  const allPieces = useMemo(
    () =>
      candidatePiece && !pieces.some((p) => p.id === candidatePiece.id)
        ? [candidatePiece, ...pieces]
        : pieces,
    [candidatePiece, pieces],
  );
  const fitPieces = useMemo(() => {
    if (!fitIds.length) return [];
    const matched = fitIds
      .map((id) => allPieces.find((piece) => piece.id === id))
      .filter((piece): piece is (typeof allPieces)[number] => Boolean(piece));
    return orderFitPieces(matched);
  }, [fitIds, allPieces]);

  const displayedCatalog = useMemo(
    () => (scope === "fit" && fitPieces.length > 1 ? fitPieces : allPieces),
    [scope, fitPieces, allPieces],
  );

  const activePiece = useMemo(
    () =>
      allPieces.find((piece) => piece.id === selectedId) ??
      fitPieces[0] ??
      allPieces[0],
    [allPieces, fitPieces, selectedId],
  );

  const busy =
    status === "Preparing" ||
    status === "Uploading" ||
    status === "Processing";

  useEffect(() => {
    if (!ready || initializedQuery.current) return;
    initializedQuery.current = true;
    void (async () => {
      const search = location.search;
      const params = new URLSearchParams(search);
      const candidateId = params.get("candidate");
      let loadedCandidate: Piece | null = null;
      if (candidateId) {
        try {
          const stored = await get<Piece | undefined>(
            candidateStorageKey(owner),
          );
          if (stored && stored.id === candidateId) {
            loadedCandidate = stored;
            setCandidatePiece(stored);
          }
        } catch {
          // Ignore storage read failure and proceed with wardrobe items.
        }
      }
      const catalog =
        loadedCandidate && !pieces.some((p) => p.id === loadedCandidate!.id)
          ? [loadedCandidate, ...pieces]
          : pieces;
      const requested = parseFitIds(search).filter((id) =>
        catalog.some((piece) => piece.id === id),
      );
      if (requested.length > 1) {
        const ordered = orderFitPieces(
          requested
            .map((id) => catalog.find((piece) => piece.id === id))
            .filter((piece): piece is Piece => Boolean(piece)),
        );
        setFitIds(ordered.map((piece) => piece.id));
        setCombineMode(true);
        setHasRecommendedFit(true);
        setScope("fit");
        if (ordered[0]) setSelectedId(ordered[0].id);
      } else if (requested.length === 1) {
        setFitIds([]);
        setCombineMode(false);
        setHasRecommendedFit(false);
        setScope("all");
        setSelectedId(requested[0]);
      }
    })();
  }, [ready, owner, pieces]);

  useEffect(() => {
    let live = true;
    async function loadSaved() {
      try {
        localStorage.removeItem("rewear.mock.looks.v1");
        const stored = await get<unknown>(storageKey);
        if (!live) return;
        if (Array.isArray(stored)) {
          const valid = stored.filter(
            (entry): entry is SavedLook =>
              Boolean(entry) &&
              typeof entry === "object" &&
              typeof (entry as SavedLook).id === "string" &&
              typeof (entry as SavedLook).resultUrl === "string",
          );
          setSaved(valid);
        } else {
          setSaved([]);
        }
        setStorageWarning("");
      } catch {
        if (live) setStorageWarning("Saved looks could not be loaded.");
      }
    }
    loadSaved();
    return () => {
      live = false;
    };
  }, [storageKey]);

  useEffect(
    () => () => {
      active.current?.abort();
      if (personUrlRef.current) URL.revokeObjectURL(personUrlRef.current);
    },
    [],
  );

  async function persistLooks(next: SavedLook[]) {
    try {
      await set(storageKey, next);
      setSaved(next);
      setStorageWarning("");
    } catch {
      setStorageWarning("Could not update saved looks in browser storage.");
    }
  }

  function clearPreview() {
    active.current?.abort();
    setResultUrl("");
    setResultGarmentId("");
    setActiveJob(null);
    setFitSteps([]);
    setProgressLabel("");
    setCompare(false);
    setStatus("Ready");
    setError("");
  }

  function setPersonPreview(blob: Blob | null) {
    if (personUrlRef.current) {
      URL.revokeObjectURL(personUrlRef.current);
      personUrlRef.current = "";
    }
    if (!blob) {
      setPersonBlob(null);
      setPersonSrc("");
      return;
    }
    const url = URL.createObjectURL(blob);
    personUrlRef.current = url;
    setPersonBlob(blob);
    setPersonSrc(url);
  }

  function deleteUploadedPhoto() {
    clearPreview();
    setPersonPreview(null);
    if (fileInput.current) fileInput.current.value = "";
  }

  async function handlePhotoChange(file: File | undefined) {
    if (resultUrl || error || status !== "Ready") clearPreview();
    if (!file) {
      setPersonPreview(null);
      return;
    }
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 15_000_000
    ) {
      setPersonPreview(null);
      setError("Choose a JPEG, PNG, or WebP photo.");
      return;
    }
    setStatus("Preparing");
    try {
      const prepared = await preparePhotoBlob(file);
      setPersonPreview(prepared);
      setStatus("Ready");
      setError("");
    } catch (err) {
      setPersonPreview(null);
      setStatus("Failed");
      setError(
        err instanceof Error
          ? err.message
          : "Could not read that photo. Choose a JPEG or PNG under 4 MB.",
      );
    }
  }

  async function validateReadyForRun() {
    if (!personBlob || !personSrc) {
      setError("Upload a clear photo of yourself first.");
      return null;
    }
    if (!adultConsent) {
      setError("Confirm you are 18+ and consent to photo processing.");
      return null;
    }
    const token = (await db?.auth.getSession())?.data.session?.access_token;
    if (!owner || !token) {
      setError("Sign in to generate live Clothsy try-on previews.");
      return null;
    }
    return token;
  }

  async function runPreview(layerOnCurrent = false) {
    if (!activePiece) {
      setError("Select a garment from your wardrobe first.");
      return;
    }
    const token = await validateReadyForRun();
    if (!token || !personBlob) return;

    const baseJob = layerOnCurrent ? activeJob : null;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setError("");
    if (!layerOnCurrent) {
      setResultUrl("");
      setResultGarmentId("");
      setActiveJob(null);
      setFitSteps([]);
    }
    setCompare(false);
    setStatus("Preparing");
    setProgressLabel(activePiece.name);

    try {
      const isSample = sampleIds.has(activePiece.id);
      const isCandidate = candidatePiece?.id === activePiece.id;
      const garmentFallback = isSample
        ? undefined
        : await preparePhotoBlob(activePiece.src, controller.signal);

      const outcome = await runTryOn(
        clothsyProvider,
        {
          garmentId: activePiece.id,
          garmentTitle: isCandidate ? activePiece.name : undefined,
          isCandidate,
          person: baseJob ? undefined : personBlob,
          personJob: baseJob ?? undefined,
          garment: garmentFallback,
          adultConsent: true,
          accessToken: token,
          requestId: crypto.randomUUID(),
        },
        controller.signal,
        (stage) => setStatus(stage),
      );

      if (!controller.signal.aborted) {
        const step: FitSequenceStep = {
          garmentId: activePiece.id,
          garmentName: activePiece.name,
          job: outcome.job,
          resultUrl: outcome.resultUrl,
        };
        setResultUrl(outcome.resultUrl);
        setResultGarmentId(activePiece.id);
        setActiveJob(outcome.job);
        setFitSteps((prev) => (layerOnCurrent ? [...prev, step] : [step]));
        setProgressLabel("");
        setStatus("Complete");
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setStatus("Failed");
        setProgressLabel("");
        setError(
          err instanceof Error
            ? err.message
            : "Virtual try-on could not be completed. Please try again.",
        );
      }
    }
  }

  async function runRecommendedFit() {
    if (fitPieces.length < 2) return;
    const token = await validateReadyForRun();
    if (!token || !personBlob) return;

    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setError("");
    setResultUrl("");
    setResultGarmentId("");
    setActiveJob(null);
    setFitSteps([]);
    setCompare(false);
    setStatus("Preparing");
    setProgressLabel("Preparing full fit…");

    try {
      const itemsWithGarments = await Promise.all(
        fitPieces.map(async (piece) => ({
          id: piece.id,
          name: piece.name,
          isCandidate: candidatePiece?.id === piece.id,
          garment: sampleIds.has(piece.id)
            ? undefined
            : await preparePhotoBlob(piece.src, controller.signal),
        })),
      );

      await runFitSequence(
        clothsyProvider,
        {
          items: itemsWithGarments,
          person: personBlob,
          adultConsent: true,
          accessToken: token,
        },
        controller.signal,
        {
          onStage({ index, total, garmentName, stage }) {
            setStatus(stage);
            setProgressLabel(`Step ${index + 1} of ${total} · ${garmentName}`);
          },
          onStepComplete(step) {
            setFitSteps((prev) => [...prev, step]);
            setResultUrl(step.resultUrl);
            setResultGarmentId(step.garmentId);
            setSelectedId(step.garmentId);
            setActiveJob(step.job);
          },
        },
      );

      if (!controller.signal.aborted) {
        setProgressLabel("");
        setStatus("Complete");
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setStatus("Failed");
        setProgressLabel("");
        setError(
          err instanceof Error
            ? err.message
            : "Could not complete the full fit preview.",
        );
      }
    }
  }

  const isCurrentSaved = Boolean(
    resultUrl && saved.some((entry) => entry.resultUrl === resultUrl),
  );
  const displayedPiece =
    allPieces.find((p) => p.id === resultGarmentId) ?? activePiece;
  const displayedIsSample = displayedPiece
    ? sampleIds.has(displayedPiece.id)
    : false;
  const savedLabel =
    fitSteps.length > 1
      ? fitSteps.map((step) => step.garmentName).join(" + ")
      : (displayedPiece?.name ?? "Studio look");

  return (
    <section className="space-y-7">
      <div>
        <p className="label mb-3">Clothsy AI · Virtual try-on</p>
        <h1>Virtual Studio</h1>
        <p className="mt-3 text-stone-600 max-w-2xl">
          Preview an individual piece or step through a recommended outfit on a
          consenting adult photo. Simulated previews illustrate general styling
          only and cannot guarantee fit, sizing, or fabric drape. No body
          modification or appearance scoring.
        </p>
      </div>

      {libraryError && <p role="alert">{libraryError}</p>}

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr] items-start">
        <div className="rounded-3xl bg-[#eee9df] p-5 sm:p-6 flex flex-col justify-between gap-5 min-w-0">
          <div className="flex justify-between items-center gap-2">
            <span className="label">
              {resultUrl ? "Clothsy preview" : "Studio stage"}
            </span>
            <span
              role="status"
              aria-live="polite"
              className="rounded-full bg-white/80 px-3 py-1 text-xs font-medium"
            >
              {status}
            </span>
          </div>

          {resultUrl ? (
            <div
              className={
                "grid gap-4 " +
                (compare && personSrc ? "grid-cols-2" : "grid-cols-1") +
                (busy ? " motion-safe:animate-pulse" : "")
              }
            >
              {compare && personSrc && (
                <div className="space-y-2 min-w-0">
                  <span className="block text-xs font-medium text-stone-600 text-center">
                    Original
                  </span>
                  <div className="relative h-72 sm:h-96 rounded-2xl bg-white/60 overflow-hidden">
                    <Image
                      unoptimized
                      fill
                      sizes="(max-width:768px) 45vw, 25vw"
                      src={personSrc}
                      alt="Original uploaded photo"
                      className="object-contain p-2"
                    />
                  </div>
                </div>
              )}
              <div className="space-y-2 min-w-0">
                {compare && personSrc && (
                  <span className="block text-xs font-medium text-forest text-center">
                    Clothsy preview
                  </span>
                )}
                <div className="relative h-72 sm:h-96 rounded-2xl bg-white/60 overflow-hidden">
                  <Image
                    unoptimized
                    fill
                    sizes="(max-width:768px) 90vw, 45vw"
                    src={resultUrl}
                    alt={
                      displayedPiece
                        ? "Virtual try-on preview of " + displayedPiece.name
                        : "Virtual try-on preview"
                    }
                    className="object-contain p-2"
                  />
                </div>
              </div>
            </div>
          ) : combineMode && fitPieces.length > 1 ? (
            <div
              className={
                "rounded-2xl bg-[#f7f4ee] p-4 flex flex-col justify-between gap-3 min-w-0 " +
                (busy ? "motion-safe:animate-pulse" : "")
              }
            >
              <span className="text-xs font-medium text-stone-600">
                {hasRecommendedFit ? "Recommended fit" : "Your combined style"} (
                {fitPieces.length} pieces · layering order)
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {fitPieces.map((piece, idx) => (
                  <div
                    key={piece.id}
                    className="relative rounded-xl bg-white/80 p-2.5 flex flex-col gap-1.5 border border-stone-200/80"
                  >
                    <span className="absolute left-2 top-2 z-10 rounded-full bg-forest px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      #{idx + 1}
                    </span>
                    <div className="relative h-28 sm:h-32 w-full">
                      <Image
                        unoptimized
                        fill
                        sizes="160px"
                        src={piece.src}
                        alt={piece.name}
                        className="object-contain mix-blend-multiply"
                      />
                    </div>
                    <span className="text-xs font-medium text-forest truncate">
                      {piece.name}
                    </span>
                    <small className="text-[11px] leading-tight">
                      {piece.category}
                      {sampleIds.has(piece.id)
                        ? " · Sample"
                        : candidatePiece?.id === piece.id
                          ? " · New item"
                          : ""}
                    </small>
                  </div>
                ))}
              </div>
              <span className="text-xs text-stone-600">
                Applied sequentially:{" "}
                {fitPieces.map((piece) => piece.name).join(" → ")}
              </span>
            </div>
          ) : (
            <div
              className={
                "rounded-2xl bg-[#f7f4ee] p-4 flex flex-col justify-between gap-3 min-w-0 " +
                (busy ? "motion-safe:animate-pulse" : "")
              }
            >
              <span className="text-xs font-medium text-stone-600">
                Selected piece
              </span>
              <div className="relative h-72 sm:h-96 w-full">
                {activePiece ? (
                  <Image
                    unoptimized
                    fill
                    sizes="(max-width:768px) 90vw, 480px"
                    src={activePiece.src}
                    alt={activePiece.name}
                    className="object-contain mix-blend-multiply"
                  />
                ) : (
                  <p className="text-sm text-stone-600 text-center pt-28">
                    Add garments to your wardrobe to start.
                  </p>
                )}
              </div>
              <span className="text-xs font-medium text-forest truncate">
                {activePiece
                  ? activePiece.name +
                    (sampleIds.has(activePiece.id) ? " (Sample piece)" : "")
                  : "None selected"}
              </span>
            </div>
          )}

          {fitSteps.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {fitSteps.map((step, index) => (
                <button
                  key={step.job.id}
                  type="button"
                  aria-pressed={resultUrl === step.resultUrl}
                  onClick={() => {
                    setResultUrl(step.resultUrl);
                    setResultGarmentId(step.garmentId);
                    setActiveJob(step.job);
                  }}
                  className="rounded-full border border-stone-300 bg-white/80 px-3 py-1.5 text-xs aria-pressed:bg-forest aria-pressed:text-white aria-pressed:border-forest"
                >
                  {index + 1}. {step.garmentName}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap justify-between items-center gap-2 text-xs text-stone-600 border-t border-stone-300/60 pt-3">
            <span className="font-medium text-forest">
              {busy && progressLabel
                ? progressLabel
                : resultUrl && displayedPiece
                  ? (fitSteps.length > 1 ? savedLabel : displayedPiece.name) +
                    (displayedIsSample ? " (Sample piece)" : "")
                  : busy
                    ? "Generating preview with Clothsy AI…"
                    : activePiece
                      ? activePiece.name +
                        (sampleIds.has(activePiece.id) ? " (Sample piece)" : "")
                      : "No garment selected"}
            </span>
            <span>
              {resultUrl
                ? "Preview links expire after " +
                  STUDIO_CAPABILITIES.autoExpiryHours +
                  " hours."
                : "Side-by-side comparison available once generated."}
            </span>
          </div>
        </div>

        <form
          className="card space-y-5 min-w-0"
          onSubmit={(e) => {
            e.preventDefault();
            if (fitPieces.length > 1) void runRecommendedFit();
            else void runPreview(false);
          }}
        >
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2>1. Choose pieces</h2>
              <div className="flex gap-1.5" role="group" aria-label="Studio mode">
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={!combineMode}
                  onClick={() => {
                    setCombineMode(false);
                    setScope("all");
                  }}
                  className="rounded-full border border-stone-300 px-3 py-1 text-xs font-medium aria-pressed:bg-forest aria-pressed:text-white aria-pressed:border-forest"
                >
                  Single piece
                </button>
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={combineMode}
                  onClick={() => {
                    setCombineMode(true);
                    if (!fitIds.length && activePiece) {
                      setFitIds([activePiece.id]);
                    }
                  }}
                  className="rounded-full border border-stone-300 px-3 py-1 text-xs font-medium aria-pressed:bg-forest aria-pressed:text-white aria-pressed:border-forest"
                >
                  Combine style
                </button>
              </div>
            </div>

            {combineMode ? (
              <div className="rounded-2xl bg-ivory p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-forest">
                    {hasRecommendedFit
                      ? `Recommended fit (${fitPieces.length} pieces)`
                      : `Your style (${fitPieces.length} pieces)`}
                  </p>
                  {fitPieces.length > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setFitIds([]);
                        setHasRecommendedFit(false);
                        setScope("all");
                      }}
                      className="text-xs underline text-stone-600 hover:text-forest"
                    >
                      Clear
                    </button>
                  )}
                </div>
                {fitPieces.length === 0 ? (
                  <p className="text-xs text-stone-600">
                    Tap two or more garments below to combine them in layering
                    order.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {fitPieces.map((piece, idx) => (
                      <span
                        key={piece.id}
                        className="inline-flex items-center gap-1 rounded-full bg-white border border-stone-200 px-2.5 py-1 text-xs text-forest"
                      >
                        <strong>#{idx + 1}</strong> {piece.name}
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={"Remove " + piece.name + " from style"}
                          onClick={() => {
                            const next = fitIds.filter((id) => id !== piece.id);
                            setFitIds(next);
                            if (next.length <= 1) setScope("all");
                          }}
                          className="text-stone-500 hover:text-forest"
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                {fitPieces.length > 1 && (
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    <button
                      type="button"
                      aria-pressed={scope === "fit"}
                      onClick={() => setScope("fit")}
                      className="rounded-full border border-stone-300 px-3 py-1 text-xs aria-pressed:bg-forest aria-pressed:text-white aria-pressed:border-forest"
                    >
                      {hasRecommendedFit
                        ? `Recommended fit (${fitPieces.length})`
                        : `Combined style (${fitPieces.length})`}
                    </button>
                    <button
                      type="button"
                      aria-pressed={scope === "all"}
                      onClick={() => setScope("all")}
                      className="rounded-full border border-stone-300 px-3 py-1 text-xs aria-pressed:bg-forest aria-pressed:text-white aria-pressed:border-forest"
                    >
                      All wardrobe ({allPieces.length})
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-stone-600">
                Single-garment preview per call, or switch to Combine style to
                layer multiple pieces. Sample pieces are labeled.
              </p>
            )}
          </div>

          {!ready ? (
            <p>Opening wardrobe…</p>
          ) : !pieces.length ? (
            <p>
              <Link className="underline" href="/wardrobe">
                Add clothes to get started
              </Link>
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 max-h-80 overflow-y-auto pr-1 pb-1">
              {displayedCatalog.map((piece) => {
                const fitStepIndex = fitPieces.findIndex(
                  (entry) => entry.id === piece.id,
                );
                const selected = combineMode
                  ? fitStepIndex >= 0
                  : activePiece?.id === piece.id;
                const isSample = sampleIds.has(piece.id);
                return (
                  <button
                    key={piece.id}
                    type="button"
                    disabled={busy}
                    aria-pressed={selected}
                    className="relative rounded-2xl border border-stone-200 aria-pressed:border-forest aria-pressed:ring-1 aria-pressed:ring-forest bg-[#f0eeeb] p-2.5 text-[13px] text-left"
                    onClick={() => {
                      if (combineMode) {
                        const exists = fitIds.includes(piece.id);
                        const next = exists
                          ? fitIds.filter((id) => id !== piece.id)
                          : [...fitIds, piece.id];
                        setFitIds(next);
                        if (!exists) setSelectedId(piece.id);
                        if (next.length <= 1) setScope("all");
                      } else {
                        setSelectedId(piece.id);
                        if (resultUrl && !activeJob) clearPreview();
                      }
                    }}
                  >
                    {combineMode && fitStepIndex >= 0 && (
                      <span className="absolute left-2 top-2 z-10 rounded-full bg-white/95 px-1.5 py-0.5 text-[10px] font-semibold text-forest shadow-xs">
                        #{fitStepIndex + 1}
                      </span>
                    )}
                    <div className="relative mx-auto h-20 w-full mb-1.5">
                      <Image
                        unoptimized
                        fill
                        sizes="120px"
                        src={piece.src}
                        alt=""
                        className="object-contain mix-blend-multiply"
                      />
                    </div>
                    <span className="block font-medium leading-snug">
                      {piece.name}
                    </span>
                    {isSample ? (
                      <small className="text-[11px]">Sample piece</small>
                    ) : candidatePiece?.id === piece.id ? (
                      <small className="text-[11px]">Potential purchase</small>
                    ) : null}
                    {selected && (
                      <Check
                        size={20}
                        className="absolute right-2 top-2 rounded-full text-white bg-forest p-1"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <div className="space-y-3 border-t border-stone-200 pt-4">
            <h2>2. Your photo (18+ only)</h2>
            <div className="rounded-2xl border border-dashed border-stone-300 bg-ivory p-4 space-y-3">
              {personSrc && (
                <div className="flex items-center gap-3 rounded-xl bg-white p-2.5 border border-stone-200">
                  <div className="relative h-20 w-16 rounded-lg overflow-hidden bg-[#f0eeeb] shrink-0">
                    <Image
                      unoptimized
                      fill
                      sizes="64px"
                      src={personSrc}
                      alt="Uploaded photo thumbnail"
                      className="object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-forest">
                      Adult photo ready
                    </p>
                    <p className="text-xs text-stone-600">
                      Prepared as JPEG · metadata removed
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-auto px-3 h-9 text-xs shrink-0 whitespace-nowrap"
                    disabled={busy}
                    onClick={deleteUploadedPhoto}
                  >
                    <Trash2 size={14} />
                    Delete photo
                  </Button>
                </div>
              )}

              <label className="block text-sm font-medium text-forest space-y-2">
                <span>
                  {personSrc
                    ? "Replace photo"
                    : "Upload a clear front-facing photo (JPEG, PNG, or WebP)"}
                </span>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={busy}
                  className="block w-full rounded-xl border border-stone-300 bg-white p-2 text-xs text-stone-700 file:mr-3 file:rounded-full file:border-0 file:bg-forest file:px-3.5 file:py-1.5 file:text-xs file:font-medium file:text-white file:cursor-pointer"
                  onChange={(e) =>
                    void handlePhotoChange(e.currentTarget.files?.[0])
                  }
                />
              </label>
            </div>
          </div>

          <div className="flex gap-3 items-start text-sm leading-relaxed">
            <input
              id={consentId}
              type="checkbox"
              checked={adultConsent}
              disabled={busy}
              className="!mt-1 !p-0 !border-0 shrink-0 cursor-pointer"
              onChange={(e) => setAdultConsent(e.currentTarget.checked)}
            />
            <label htmlFor={consentId} className="!w-auto cursor-pointer">
              I confirm I am 18 or older, this is a photo of me (no minors), and
              I consent to Clothsy AI processing it for this virtual try-on.
            </label>
          </div>

          {error && <p role="alert">{error}</p>}

          {!owner ? (
            <div className="rounded-2xl bg-ivory p-4 space-y-3">
              <p className="text-sm text-forest">
                Sign in with your private account to generate live Clothsy
                previews and protect your photos.
              </p>
              <Button asChild className="w-full">
                <Link href="/login">Sign in to try on</Link>
              </Button>
            </div>
          ) : busy ? (
            <Button
              type="button"
              className="w-full"
              onClick={clearPreview}
            >
              Cancel
            </Button>
          ) : (
            <div className="space-y-2.5">
              {combineMode && fitPieces.length > 1 && (
                <Button
                  type="button"
                  className="w-full"
                  disabled={!ready}
                  onClick={() => void runRecommendedFit()}
                >
                  <Layers size={17} />
                  {hasRecommendedFit
                    ? `Preview full fit (${fitPieces.length} pieces)`
                    : `Preview combined style (${fitPieces.length} pieces)`}
                </Button>
              )}
              {resultUrl ? (
                <div className="flex gap-2 flex-wrap">
                  <Button
                    type="button"
                    variant={fitPieces.length > 1 ? "outline" : "default"}
                    className={
                      fitPieces.length > 1
                        ? "w-auto px-4 whitespace-nowrap"
                        : "whitespace-nowrap"
                    }
                    disabled={isCurrentSaved || !displayedPiece}
                    onClick={async () => {
                      if (!displayedPiece || !personSrc) return;
                      const persistedPerson = personBlob
                        ? await blobToDataUrl(personBlob)
                        : personSrc;
                      const entry: SavedLook = {
                        id: crypto.randomUUID(),
                        garmentId: displayedPiece.id,
                        garmentName: savedLabel,
                        garmentSrc: displayedPiece.src,
                        isSample: displayedIsSample,
                        personSrc: persistedPerson,
                        resultUrl,
                        createdAt: new Date().toISOString(),
                        expiresAt: new Date(
                          Date.now() +
                            STUDIO_CAPABILITIES.autoExpiryHours * 60 * 60 * 1000,
                        ).toISOString(),
                      };
                      void persistLooks([entry, ...saved]);
                    }}
                  >
                    <Bookmark size={16} />
                    {isCurrentSaved ? "Saved" : "Save look"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-auto px-4 whitespace-nowrap"
                    aria-pressed={compare}
                    onClick={() => setCompare(!compare)}
                  >
                    <Columns2 size={16} />
                    {compare ? "Single view" : "Compare"}
                  </Button>
                  {activeJob &&
                    activePiece &&
                    activePiece.id !== resultGarmentId && (
                      <Button
                        type="button"
                        variant="outline"
                        className="w-auto px-4 whitespace-nowrap"
                        onClick={() => void runPreview(true)}
                      >
                        <Layers size={16} />
                        Layer {activePiece.name}
                      </Button>
                    )}
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-auto px-4 whitespace-nowrap"
                    onClick={clearPreview}
                  >
                    New preview
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant={fitPieces.length > 1 ? "outline" : "default"}
                  className="w-full"
                  disabled={!ready || !activePiece}
                  onClick={() => void runPreview(false)}
                >
                  <Sparkles size={17} />
                  {status === "Failed"
                    ? "Retry selected piece"
                    : activePiece
                      ? "Preview " + activePiece.name
                      : "Create try-on preview"}
                </Button>
              )}
            </div>
          )}

          <p className="text-xs text-stone-600 leading-relaxed">
            Full-fit previews apply each piece sequentially (1 Clothsy call per
            piece). Clothsy expires uploads and result links after{" "}
            {STUDIO_CAPABILITIES.autoExpiryHours} hours. Deleting your photo or
            saved looks removes them from ReWear immediately.
          </p>
        </form>
      </div>

      <div className="border-t border-stone-200 pt-6 space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h2>Saved looks</h2>
            <p className="mt-1 text-stone-600">
              {saved.length
                ? "Private to your profile on this device. Clothsy result URLs remain active for 24 hours."
                : "Save a generated preview to compare or revisit it."}
            </p>
          </div>
          {saved.length > 0 && (
            <Button
              type="button"
              variant="outline"
              className="w-auto px-4 whitespace-nowrap"
              onClick={() => void persistLooks([])}
            >
              <Trash2 size={15} />
              Delete all looks
            </Button>
          )}
        </div>
        {storageWarning && <p role="alert">{storageWarning}</p>}
        <div className="flex gap-4 flex-wrap">
          {saved.map((entry) => {
            const expired = isExpiredLook(entry.expiresAt);
            return (
              <div
                key={entry.id}
                className="relative rounded-2xl bg-ivory p-3 w-44"
              >
                <button
                  type="button"
                  className="w-full text-left"
                  aria-label={"Open " + entry.garmentName}
                  onClick={() => {
                    active.current?.abort();
                    setSelectedId(entry.garmentId);
                    setResultGarmentId(entry.garmentId);
                    setPersonSrc(entry.personSrc);
                    setResultUrl(entry.resultUrl);
                    setActiveJob(null);
                    setFitSteps([]);
                    setCompare(true);
                    setStatus("Complete");
                    setError("");
                  }}
                >
                  <div className="relative h-40 w-full mb-2 rounded-xl overflow-hidden bg-white">
                    <Image
                      unoptimized
                      fill
                      sizes="160px"
                      src={expired ? entry.garmentSrc : entry.resultUrl}
                      alt={entry.garmentName}
                      className="object-contain"
                    />
                  </div>
                  <span className="block text-sm font-medium leading-tight">
                    {entry.garmentName}
                  </span>
                  <small>
                    {expired
                      ? "Preview expired (24h)"
                      : entry.isSample
                        ? "Sample piece"
                        : "Wardrobe piece"}
                  </small>
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  className="absolute top-1 right-1 h-8 w-8 p-0"
                  aria-label={"Remove " + entry.garmentName}
                  onClick={() =>
                    void persistLooks(
                      saved.filter((item) => item.id !== entry.id),
                    )
                  }
                >
                  <Trash2 size={15} />
                </Button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
