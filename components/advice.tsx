"use client";
import Photo from "./photo";
import { useState } from "react";
import { set as idbSet } from "idb-keyval";
import { candidateStorageKey } from "../lib/studio";
import Image from "next/image";
import Link from "next/link";
import { ask, useLibrary, today } from "../lib/library";
import { evaluate, suggest } from "../lib/outfits";
import type { Piece } from "../lib/catalog";
import { Button } from "./ui/button";
import { Fields, attributes } from "./fields";
export type Closet = ReturnType<typeof useLibrary>;
export function Outfit({
  items,
  closet,
  plan = true,
  candidate,
}: {
  items: Piece[];
  closet: Closet;
  plan?: boolean;
  candidate?: Piece;
}) {
  const studioItems = items.filter(
    (p) =>
      closet.pieces.some((owned) => owned.id === p.id) ||
      (candidate && p.id === candidate.id),
  );
  const candidateQuery =
    candidate && studioItems.some((p) => p.id === candidate.id)
      ? "&candidate=" + encodeURIComponent(candidate.id)
      : "";
  const studioHref =
    studioItems.length > 1
      ? "/studio?items=" +
        studioItems.map((p) => encodeURIComponent(p.id)).join(",") +
        candidateQuery
      : studioItems.length === 1
        ? "/studio?item=" + encodeURIComponent(studioItems[0].id) + candidateQuery
        : "";
  const [done, set] = useState(false);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
        {items.map((p) => (
          <div key={p.id} className="text-center text-xs break-words">
            <div className="relative rounded-xl overflow-hidden bg-[#f0eeeb] aspect-square mb-2">
              <Image
                fill
                sizes="180px"
                className="object-contain"
                alt=""
                src={p.src}
              />
            </div>
            {p.name}
          </div>
        ))}
      </div>
      <div className="flex items-center flex-wrap gap-3">
        {plan && items.length > 0 && (
          <Button
            disabled={done}
            onClick={async () => {
              const { update, lib } = closet;
              if (
                await update({
                  ...lib,
                  events: [
                    ...lib.events,
                    {
                      id: crypto.randomUUID(),
                      date: today(),
                      ids: items.map((p) => p.id),
                      worn: false,
                    },
                  ],
                })
              )
                set(true);
            }}
          >
            {done ? "Added to calendar" : "Plan for today"}
          </Button>
        )}
        {studioHref && (
          <Link className="underline" href={studioHref}>
            {studioItems.length > 1
              ? "Try full fit in Studio"
              : "Try on " + studioItems[0].name + " in Studio"}
          </Link>
        )}
      </div>
    </div>
  );
}
type Message = {
  request: string;
  source: string;
  ids: string[];
  reason: string;
};
export function Stylist({ closet }: { closet: Closet }) {
  const { pieces, lib, owner } = closet;
  const [messages, show] = useState<Message[]>([]),
    [busy, wait] = useState(false);
  return (
    <div className="space-y-5">
      <div className="card">
        <h2>What are you dressing for?</h2>
        <p>
          {owner
            ? "Send wardrobe tags and your request to Gemini, or use local suggestions."
            : "Local suggestions use your wardrobe tags. Try “cold day at the office” or “casual summer lunch”."}
        </p>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              data = new FormData(form);
            const request = String(data.get("request")).trim();
            const context = [
              lib.style,
              ...messages.slice(-2).map((m) => m.request),
              request,
              data.get("weather"),
              "Budget $" + data.get("budget"),
            ]
              .join(" ")
              .slice(-800);
            wait(true);
            let result = null;
            if (owner && data.has("cloud"))
              try {
                result = await ask({
                  request: context,
                  items: pieces
                    .slice(0, 100)
                    .map((p) => ({ ...p, src: undefined })),
                });
              } catch {}
            const fallback = suggest(
              pieces,
              context,
              undefined,
              /another|different/i.test(request) ? messages.length : 0,
            );
            show([
              ...messages,
              {
                request,
                source: result
                  ? "Gemini"
                  : data.has("cloud")
                    ? "Gemini unavailable · Local rules"
                    : "Local rules",
                ...(result ?? fallback),
              },
            ]);
            wait(false);
            (form.elements.namedItem("request") as HTMLInputElement).value = "";
          }}
        >
          <label>
            Occasion or follow-up
            <input
              name="request"
              required
              maxLength={250}
              placeholder="Something smart for dinner…"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label>
              Weather
              <select name="weather">
                {["Auto", "Warm", "Cold", "Rainy"].map((w) => (
                  <option key={w}>{w}</option>
                ))}
              </select>
            </label>
            <label>
              Extra budget ($)
              <input type="number" min="0" defaultValue="0" name="budget" />
            </label>
          </div>
          {owner && (
            <label>
              <input name="cloud" type="checkbox" /> Use Gemini
            </label>
          )}
          <Button disabled={busy || !pieces.length}>
            {busy ? "Styling…" : "Suggest outfit"}
          </Button>
        </form>
      </div>
      {messages
        .map((m, i) => (
          <div key={i} className="card">
            <p className="label">{m.source}</p>
            <h2>{m.request}</h2>
            <p>{m.reason}</p>
            <Outfit
              closet={closet}
              items={m.ids.flatMap((id) => pieces.filter((p) => p.id === id))}
            />
          </div>
        ))
        .reverse()}
    </div>
  );
}
export function Advisor({ closet }: { closet: Closet }) {
  const [candidate, set] = useState<Piece>(),
    [issue, warn] = useState("");
  const { pieces, lib, update, owner } = closet;
  const result = candidate && evaluate(candidate, pieces);
  return (
    <div className="grid lg:grid-cols-[minmax(280px,2fr)_3fr] gap-6 items-start">
      <form
        className="card"
        onSubmit={async (e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget),
            file = data.get("photo") as File;
          try {
            if (
              file.size > 4000000 ||
              !["image/png", "image/webp", "image/jpeg"].includes(file.type)
            )
              throw Error();
            const bmp = await createImageBitmap(file, {
              imageOrientation: "from-image",
            });
            const scale = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(bmp.width * scale));
            canvas.height = Math.max(1, Math.round(bmp.height * scale));
            const ctx = canvas.getContext("2d");
            let src: string;
            if (ctx) {
              ctx.fillStyle = "#fff";
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
              bmp.close();
              src = canvas.toDataURL("image/jpeg", 0.82);
            } else {
              bmp.close();
              const reader = new FileReader();
              src = await new Promise<string>((ok, fail) => {
                reader.onload = () => ok(String(reader.result));
                reader.onerror = fail;
                reader.readAsDataURL(file);
              });
            }
            const nextCandidate: Piece = {
              ...attributes(data),
              src,
              id: crypto.randomUUID(),
            };
            try {
              await idbSet(candidateStorageKey(owner), nextCandidate);
            } catch {
              // Still allow local compatibility evaluation if storage is blocked.
            }
            set(nextCandidate);
            warn("");
          } catch {
            warn("Select a valid JPG, PNG or WebP up to 4 MB.");
          }
        }}
      >
        <h2>Potential purchase</h2>
        <Photo />
        <Fields cloud={!!owner} />
        <Button>Check compatibility</Button>
        {issue && <p role="alert">{issue}</p>}
      </form>
      {candidate && result ? (
        <div className="space-y-5" key={candidate.id}>
          <div className="card">
            <p className="label">Compatibility index · Prototype</p>
            <h2>
              {candidate.name} · {result.score}/100
            </h2>
            <p>
              {!pieces.length
                ? "Add clothes to assess compatibility."
                : result.similar.length
                  ? "Compare your similar pieces before buying."
                  : result.combos.length
                    ? "This piece adds new outfit options."
                    : "Limited combinations. Consider waiting."}
            </p>
            {result.parts.map((p) => (
              <div key={p.label}>
                <div className="flex justify-between">
                  <strong>{p.label}</strong>
                  {p.value}/{p.max}
                </div>
                <progress
                  className="w-full accent-forest"
                  value={p.value}
                  max={p.max}
                />
                <p>{p.why}</p>
              </div>
            ))}
            <p>
              Estimated from the tags you provided. This score evaluates
              wardrobe utility only.
            </p>
            <p>
              Similar pieces ·{" "}
              {result.similar.map((p) => p.name).join(", ") || "None found"}
            </p>
            <Button
              disabled={lib.skips.some((x) => x.id === candidate.id)}
              onClick={() =>
                update({
                  ...lib,
                  skips: [
                    ...lib.skips,
                    {
                      id: candidate.id,
                      name: candidate.name,
                      price: candidate.price ?? 0,
                    },
                  ],
                })
              }
            >
              {lib.skips.some((x) => x.id === candidate.id)
                ? "Recorded in analytics"
                : "I decided to skip this purchase"}
            </Button>
          </div>
          {result.combos.map((set, i) => (
            <div className="card" key={i}>
              <h2>Combination {i + 1}</h2>
              <Outfit
                items={set}
                closet={closet}
                plan={false}
                candidate={candidate}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="card">
          <h2>Will you wear it?</h2>
          <p>
            Compare a new piece with your wardrobe. Add its color, season and
            style to check for similar items and possible outfits.
          </p>
          <Outfit items={pieces.slice(0, 5)} closet={closet} plan={false} />
        </div>
      )}
    </div>
  );
}
