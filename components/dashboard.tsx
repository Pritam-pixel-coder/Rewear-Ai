"use client";
import Photo from "./photo";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useLibrary, today } from "../lib/library";
import { Fields, attributes } from "./fields";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Plus,
  ArrowRight,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Heart,
  X,
  Search,
  ScanLine,
  ShoppingBag,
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
    [direction, setDirection] = useState(1),
    [paused, setPaused] = useState(false),
    [filter, choose] = useState("All"),
    [query, search] = useState("");
  const [panel, show] = useState<"add" | "look" | Piece>("add");
  const dialog = useRef<HTMLDialogElement>(null);
  const motionOff = useReducedMotion();
  const look = looks[index];
  function goTo(nextIndex: number, dir: number) {
    setDirection(dir);
    select((nextIndex + looks.length) % looks.length);
  }
  useEffect(() => {
    if (wardrobe || paused) return;
    const timer = setInterval(() => {
      setDirection(1);
      select((current) => (current + 1) % looks.length);
    }, 3500);
    return () => clearInterval(timer);
  }, [wardrobe, paused]);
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
        <div className="bento">
          <section
            className="hero"
            aria-label="Daily inspiration"
            onFocusCapture={() => setPaused(true)}
            onBlurCapture={() => setPaused(false)}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                className="photo"
                key={look.image}
                initial={
                  motionOff ? { opacity: 1 } : { opacity: 0.2, scale: 1.04 }
                }
                animate={{ opacity: 1, scale: 1 }}
                exit={
                  motionOff ? { opacity: 1 } : { opacity: 0.2, scale: 0.99 }
                }
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              >
                <Image
                  src={"/" + look.image + ".jpg"}
                  fill
                  priority
                  sizes="(max-width:800px) 100vw, 55vw"
                  alt={look.pieces.join(", ")}
                />
              </motion.div>
            </AnimatePresence>
            <div className="copy">
              <div className="label flex gap-2 items-center">
                <Sparkles size={18} />
                Outfit of the day
              </div>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={look.image}
                  initial={
                    motionOff
                      ? { opacity: 1 }
                      : { opacity: 0, x: direction * 20 }
                  }
                  animate={{ opacity: 1, x: 0 }}
                  exit={
                    motionOff
                      ? { opacity: 1 }
                      : { opacity: 0, x: direction * -16 }
                  }
                  transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                >
                  <h2 aria-live="polite">{look.title}</h2>
                  <p>{look.summary}</p>
                </motion.div>
              </AnimatePresence>
              <Button onClick={() => open("look")}>
                View outfit <ArrowRight size={17} />
              </Button>
            </div>
            <div className="controls items-center">
              <div
                className="flex gap-1.5 mr-2"
                role="group"
                aria-label="Choose outfit"
              >
                {looks.map((item, i) => (
                  <button
                    key={item.image}
                    type="button"
                    aria-label={"Show " + item.title}
                    aria-pressed={i === index}
                    onClick={() => goTo(i, i >= index ? 1 : -1)}
                    className={
                      "h-2 rounded-full transition-all duration-300 " +
                      (i === index
                        ? "w-6 bg-forest"
                        : "w-2 bg-forest/30 hover:bg-forest/55")
                    }
                  />
                ))}
              </div>
              {[-1, 1].map((d) => (
                <Button
                  key={d}
                  aria-label={d === 1 ? "Next outfit" : "Previous outfit"}
                  variant="ghost"
                  onClick={() => goTo(index + d, d)}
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

          <div className="bento-side">
            <div className="bento-stat">
              <p className="label">Your atelier</p>
              <div className="bento-metrics">
                <div>
                  <strong>{pieces.length}</strong>
                  <span>Pieces</span>
                </div>
                <div>
                  <strong>{lib.favorites.length}</strong>
                  <span>Favorites</span>
                </div>
                <div>
                  <strong>{lib.events.filter((e) => e.worn).length}</strong>
                  <span>Worn</span>
                </div>
              </div>
              <Link href="/stylist" className="bento-link">
                Plan a look with AI Stylist <ArrowRight size={15} />
              </Link>
            </div>

            <div className="bento-shortcuts">
              <Link href="/studio" className="bento-tile">
                <ScanLine size={20} />
                <strong>Virtual Studio</strong>
                <span>Try on & combine styles</span>
              </Link>
              <Link href="/shopping" className="bento-tile">
                <ShoppingBag size={20} />
                <strong>Purchase Advisor</strong>
                <span>Score before you buy</span>
              </Link>
            </div>
          </div>
        </div>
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
