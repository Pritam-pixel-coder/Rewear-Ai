"use client";
import Photo from "./photo";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useLibrary, today } from "../lib/library";
import { Fields, attributes } from "./fields";
import { motion, useReducedMotion } from "framer-motion";
import {
  Plus,
  ArrowRight,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Heart,
  X,
  Search,
} from "lucide-react";
import { Button } from "./ui/button";

const looks = [
  {
    image: 275,
    title: "Coastal Ease",
    summary: "Breton stripes, relaxed linen, and a touch of sunshine.",
    pieces: [
      "Striped long-sleeve tee",
      "White wide-leg pants",
      "Minimal sandals",
    ],
  },
  {
    image: 272,
    title: "Modern Classic",
    summary: "A soft striped knit meets a flowing black silhouette.",
    pieces: ["Striped cardigan", "Black maxi skirt", "Black sandals"],
  },
  {
    image: 261,
    title: "Soft Neutrals",
    summary: "Creamy layers and warm sand tones for a tonal look.",
    pieces: ["Ivory sweater", "Light shirt", "Sand trousers"],
  },
];
import { type Piece } from "../lib/catalog";
const categories = [
  "All",
  "Tops",
  "Bottoms",
  "Outerwear",
  "Shoes",
  "Accessories",
];
export default function Dashboard({
  wardrobe = false,
}: {
  wardrobe?: boolean;
}) {
  const { lib, update, ready, error, owner, pieces } = useLibrary();
  const [date, stamp] = useState(""),
    [index, select] = useState(0),
    [filter, choose] = useState("All"),
    [query, search] = useState("");
  const [panel, show] = useState<"add" | "look" | Piece>("add");
  const dialog = useRef<HTMLDialogElement>(null);
  const motionOff = useReducedMotion();
  const look = looks[index];
  useEffect(() => {
    queueMicrotask(() =>
      stamp(
        new Intl.DateTimeFormat("en-US", {
          weekday: "long",
          month: "long",
          day: "numeric",
          year: "numeric",
        }).format(new Date()),
      ),
    );
  }, []);
  function open(value: typeof panel) {
    show(value);
    dialog.current?.showModal();
  }
  function close() {
    dialog.current?.close();
  }
  const filtered = pieces.filter(
    (item) =>
      (filter === "All" ||
        filter === item.category ||
        (filter === "Favorites" && lib.favorites.includes(item.id))) &&
      [item.name, item.color, item.style, item.pattern, item.season]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <>
      <div className="top">
        <div>
          <div className="date">{date}</div>
          <h1>
            {wardrobe
              ? "My Wardrobe"
              : "Welcome back, " +
                (lib.nickname || (owner ? "there" : "Olivia"))}
          </h1>
        </div>
        <Button disabled={!ready} onClick={() => open("add")}>
          <Plus size={18} />
          Add item
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!wardrobe && (
        <section className="hero" aria-label="Daily inspiration">
          <motion.div
            className="photo"
            key={index}
            initial={{ opacity: motionOff ? 1 : 0.65 }}
            animate={{ opacity: 1 }}
          >
            <Image
              src={"/" + look.image + ".jpg"}
              fill
              priority
              sizes="(max-width:800px) 100vw, 55vw"
              alt={look.pieces.join(", ")}
            />
          </motion.div>
          <div className="copy">
            <div className="label flex gap-2 items-center">
              <Sparkles size={18} />
              Outfit of the day
            </div>
            <h2 aria-live="polite">{look.title}</h2>
            <p>{look.summary}</p>
            <Button onClick={() => open("look")}>
              View outfit <ArrowRight size={17} />
            </Button>
          </div>
          <div className="controls">
            {[-1, 1].map((d) => (
              <Button
                key={d}
                aria-label={d === 1 ? "Next outfit" : "Previous outfit"}
                variant="ghost"
                onClick={() =>
                  select((index + d + looks.length) % looks.length)
                }
              >
                {d === 1 ? (
                  <ChevronRight size={19} />
                ) : (
                  <ChevronLeft size={19} />
                )}
              </Button>
            ))}
          </div>
        </section>
      )}
      <section>
        {!wardrobe ? (
          <div className="sectionTitle">
            <h2>My Wardrobe</h2>
            <Link href="/wardrobe">
              View all <ArrowRight size={17} />
            </Link>
          </div>
        ) : (
          <label className="search">
            <Search size={18} />
            <input
              type="search"
              value={query}
              onChange={(e) => search(e.target.value)}
              placeholder="Search wardrobe"
              aria-label="Search wardrobe"
            />
          </label>
        )}
        <div className="filters">
          {[...categories, "Favorites"].map((c) => (
            <button
              key={c}
              aria-pressed={filter === c}
              onClick={() => choose(c)}
            >
              {c === "Favorites" && <Heart size={15} />}
              {c}
            </button>
          ))}
        </div>
        <div className="pieces">
          {filtered.slice(0, wardrobe ? undefined : 5).map((item) => {
            const liked = lib.favorites.includes(item.id);
            return (
              <article key={item.id}>
                <button className="piece" onClick={() => open(item)}>
                  <div className="frame">
                    <Image
                      fill
                      sizes="(max-width:700px) 50vw, 20vw"
                      src={item.src}
                      alt=""
                    />
                  </div>
                  {item.name}
                  <small>{item.category}</small>
                </button>
                <button
                  disabled={!ready}
                  className="heart"
                  aria-label={"Favorite " + item.name}
                  aria-pressed={liked}
                  onClick={() =>
                    update({
                      ...lib,
                      favorites: liked
                        ? lib.favorites.filter((id) => id !== item.id)
                        : [...lib.favorites, item.id],
                    })
                  }
                >
                  <Heart size={17} fill={liked ? "currentColor" : "none"} />
                </button>
              </article>
            );
          })}
        </div>
        {!filtered.length && (
          <p className="py-12 text-center">
            {filter === "Favorites" && !query
              ? "Tap a heart to save a favorite."
              : "No pieces match your filters."}
          </p>
        )}
        <p className="mt-7 text-xs text-stone-600">
          {lib.demo ? "Sample pieces included · " : ""}
          {owner
            ? "Private cloud wardrobe"
            : "Stored in this browser only"} ·{" "}
          <Link href="/settings">Settings</Link>
        </p>
      </section>
      <dialog ref={dialog} aria-label="Wardrobe details" className="modal">
        <Button
          aria-label="Close"
          className="close"
          variant="ghost"
          onClick={close}
        >
          <X size={20} />
        </Button>
        {panel === "add" ? (
          <AddPiece
            cloud={!!owner}
            onSave={async (item) => {
              if (await update({ ...lib, items: [item, ...lib.items] })) {
                choose("All");
                search("");
                close();
                return true;
              }
              return false;
            }}
          />
        ) : panel === "look" ? (
          <>
            <div className="portrait">
              <Image
                src={"/" + look.image + ".jpg"}
                fill
                sizes="400px"
                alt={look.title}
              />
            </div>
            <h2>{look.title}</h2>
            <p>Sample editorial look</p>
            <ul className="mt-4 list-disc pl-5">
              {look.pieces.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <div className="portrait">
              <Image fill sizes="400px" src={panel.src} alt={panel.name} />
            </div>
            <h2>{panel.name}</h2>
            <p>
              {panel.category} ·{" "}
              {
                lib.events.filter((e) => e.worn && e.ids.includes(panel.id))
                  .length
              }{" "}
              wears
            </p>
            <Button
              className="my-3"
              disabled={lib.events.some(
                (e) => e.worn && e.date === today() && e.ids.includes(panel.id),
              )}
              onClick={async () => {
                if (
                  await update({
                    ...lib,
                    events: [
                      ...lib.events,
                      {
                        date: today(),
                        ids: [panel.id],
                        worn: true,
                        id: crypto.randomUUID(),
                      },
                    ],
                  })
                )
                  close();
              }}
            >
              Worn today
            </Button>
            {lib.items.some((p) => p.id === panel.id) && (
              <form
                key={panel.id}
                className="space-y-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const fields = attributes(new FormData(e.currentTarget));
                  if (
                    await update({
                      ...lib,
                      items: lib.items.map((p) =>
                        p.id === panel.id ? { ...p, ...fields } : p,
                      ),
                    })
                  )
                    close();
                }}
              >
                <Fields item={panel} />
                <Button>Save changes</Button>
              </form>
            )}
            {lib.items.some((x) => x.id === panel.id) ? (
              <Button
                className="mt-6"
                onClick={async () => {
                  if (
                    await update({
                      ...lib,
                      events: lib.events
                        .map((e) => ({
                          ...e,
                          ids: e.ids.filter((id) => id !== panel.id),
                        }))
                        .filter((e) => e.ids.length),
                      items: lib.items.filter((x) => x.id !== panel.id),
                      favorites: lib.favorites.filter((x) => x !== panel.id),
                    })
                  ) {
                    show("add");
                    close();
                  }
                }}
              >
                {owner ? "Delete item" : "Delete from browser"}
              </Button>
            ) : (
              <small>Sample item</small>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </dialog>
    </>
  );
}
function AddPiece({
  onSave,
  cloud,
}: {
  cloud: boolean;
  onSave: (item: Piece) => Promise<boolean>;
}) {
  const [issue, warn] = useState(""),
    [busy, wait] = useState(false);
  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget,
          data = new FormData(form),
          file = data.get("photo") as File;
        if (
          !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
          file.size > 4000000
        )
          return warn("Choose a JPG, PNG or WebP under 4 MB.");
        wait(true);
        try {
          const bitmap = await createImageBitmap(file);
          bitmap.close();
          const reader = new FileReader();
          const src = await new Promise<string>((ok, fail) => {
            reader.onload = () => ok(String(reader.result));
            reader.onerror = fail;
            reader.readAsDataURL(file);
          });
          if (
            await onSave({
              id: crypto.randomUUID(),
              ...attributes(data),
              src,
            })
          ) {
            form.reset();
            warn("");
          }
        } catch {
          warn("Unable to read that image. Try a different photo.");
        } finally {
          wait(false);
        }
      }}
    >
      <h2>Add item</h2>
      <p>
        Choose a garment photo.{" "}
        {cloud
          ? "Stored in private cloud storage."
          : "It stays in this browser."}
      </p>
      <Photo />
      <Fields cloud={cloud} />
      {issue && <p role="alert">{issue}</p>}
      <Button disabled={busy}>Save item</Button>
    </form>
  );
}
