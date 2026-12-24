"use client";
import { useState } from "react";
import { type Closet, Outfit } from "./advice";
import { today } from "../lib/library";
import { suggest } from "../lib/outfits";
import { Button } from "./ui/button";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
function history({ lib, pieces }: Closet) {
  return lib.events
    .map((e) => ({
      ...e,
      ids: e.ids.filter((id) => pieces.some((p) => p.id === id)),
    }))
    .filter((e) => e.ids.length)
    .sort((a, b) => b.date.localeCompare(a.date));
}
function usage(closet: Closet) {
  const worn = history(closet).filter((e) => e.worn);
  return closet.pieces
    .map((item) => {
      const dates = [
        ...new Set(
          worn.filter((e) => e.ids.includes(item.id)).map((e) => e.date),
        ),
      ];
      return { item, count: dates.length, last: dates[0] || "Never" };
    })
    .sort((a, b) => a.count - b.count || a.last.localeCompare(b.last));
}
export function Revival({ closet }: { closet: Closet }) {
  const [choice, pick] = useState(""),
    [rotation, next] = useState(0);
  const list = usage(closet);
  const focus = list.find((p) => p.item.id === choice) ?? list[0];
  const look = suggest(closet.pieces, closet.lib.style, focus.item, rotation);
  return (
    <div className="grid lg:grid-cols-[1fr_2fr] gap-5 items-start">
      <div className="card">
        <h2>Least worn</h2>
        <p>Sorted by wear days, then by last wear.</p>
        {list.map(({ item, count }) => (
          <button
            className="flex gap-3 w-full text-left items-center rounded-xl p-2 aria-pressed:bg-ivory"
            aria-pressed={item.id === focus.item.id}
            key={item.id}
            onClick={() => {
              pick(item.id);
              next(0);
            }}
          >
            <Image
              alt=""
              src={item.src}
              width={48}
              height={60}
              className="rounded-lg object-contain h-14"
            />
            <span>
              {item.name}
              <small>{count} wear days</small>
            </span>
          </button>
        ))}
      </div>
      <div className="card lg:sticky lg:top-8">
        <p className="label">Last worn · {focus.last}</p>
        <h2>Revisit your {focus.item.name.toLowerCase()}</h2>
        <p>
          {look.ids.length > 1
            ? look.reason
            : "Add pieces from other categories to build a full look."}
        </p>
        <Outfit
          key={look.ids.join()}
          closet={closet}
          items={look.ids.flatMap((id) =>
            closet.pieces.filter((p) => p.id === id),
          )}
        />
        {look.ids.length > 1 && (
          <button className="underline" onClick={() => next(rotation + 1)}>
            Try another combination
          </button>
        )}
      </div>
    </div>
  );
}
export function Calendar({ closet }: { closet: Closet }) {
  const { lib, update, pieces } = closet;
  const [date, pick] = useState(today()),
    [ids, select] = useState<string[]>([]);
  const [year, month] = date.split("-").map(Number);
  const events = history(closet);
  const prefix = date.slice(0, 8);
  const dateKey = (n: number) => prefix + String(n).padStart(2, "0");
  const monthName = new Date(year, month - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
  const move = (i: number) =>
    pick(new Date(Date.UTC(year, month - 1 + i, 1)).toISOString().slice(0, 10));
  return (
    <div className="grid xl:grid-cols-[1.2fr_1fr] gap-5 items-start">
      <div className="space-y-5">
        <div className="card">
          <div className="flex justify-between items-center">
            <Button
              aria-label="Previous month"
              variant="ghost"
              onClick={() => move(-1)}
            >
              <ChevronLeft />
            </Button>
            <h2>{monthName}</h2>
            <Button
              aria-label="Next month"
              variant="ghost"
              onClick={() => move(1)}
            >
              <ChevronRight />
            </Button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) => (
              <span key={day}>{day}</span>
            ))}
            {Array.from(
              { length: new Date(year, month, 0).getDate() },
              (_, i) => {
                const value = dateKey(i + 1);
                return (
                  <button
                    key={value}
                    aria-label={value}
                    aria-pressed={date === value}
                    className="relative rounded-lg h-11 hover:bg-ivory aria-pressed:bg-forest aria-pressed:text-white"
                    style={
                      !i
                        ? {
                            gridColumnStart:
                              new Date(year, month - 1, 1).getDay() + 1,
                          }
                        : undefined
                    }
                    onClick={() => pick(value)}
                  >
                    {i + 1}
                    {events.some((e) => e.date === value) && (
                      <span className="absolute bottom-1 left-1/2 w-1 h-1 bg-current rounded-full" />
                    )}
                  </button>
                );
              },
            )}
          </div>
          <button className="underline" onClick={() => pick(today())}>
            Today
          </button>
        </div>
        <h2>{date}</h2>
        {!events.some((e) => e.date === date) && (
          <p>No outfits on this day yet.</p>
        )}
        {events
          .filter((e) => e.date === date)
          .map((e) => (
            <div className="card" key={e.id}>
              <p className="label">{e.worn ? "Worn" : "Planned"}</p>
              <Outfit
                closet={closet}
                items={pieces.filter((p) => e.ids.includes(p.id))}
                plan={false}
              />
              <div className="flex gap-4">
                {date <= today() && (
                  <Button
                    onClick={() =>
                      update({
                        ...lib,
                        events: lib.events.map((x) =>
                          x.id === e.id ? { ...x, worn: !x.worn } : x,
                        ),
                      })
                    }
                  >
                    {e.worn ? "Undo wear" : "Mark worn"}
                  </Button>
                )}
                <button
                  className="underline"
                  onClick={() =>
                    update({
                      ...lib,
                      events: lib.events.filter((x) => x.id !== e.id),
                    })
                  }
                >
                  Remove entry
                </button>
              </div>
            </div>
          ))}
      </div>
      <div className="card">
        <h2>Build an outfit</h2>
        <p>Select pieces for {date}.</p>
        <div className="grid grid-cols-3 gap-2">
          {pieces.map((p) => (
            <button
              key={p.id}
              aria-pressed={ids.includes(p.id)}
              className="text-xs rounded-lg p-2 aria-pressed:ring-2 aria-pressed:ring-forest"
              onClick={() =>
                select(
                  ids.includes(p.id)
                    ? ids.filter((id) => id !== p.id)
                    : [...ids, p.id],
                )
              }
            >
              <Image
                width={72}
                height={90}
                className="h-20 mx-auto object-contain rounded-lg mb-1"
                src={p.src}
                alt=""
              />
              {p.name}
            </button>
          ))}
        </div>
        <Button
          disabled={!ids.length}
          onClick={async () => {
            if (
              await update({
                ...lib,
                events: [
                  ...lib.events,
                  { id: crypto.randomUUID(), ids, date, worn: false },
                ],
              })
            )
              select([]);
          }}
        >
          Save plan
        </Button>
      </div>
    </div>
  );
}
export function Analytics({ closet }: { closet: Closet }) {
  const { lib, update, pieces } = closet;
  const stats = usage(closet),
    worn = history(closet).filter((e) => e.worn);
  const percent = Math.round(
    (stats.filter((s) => s.count).length / Math.max(1, pieces.length)) * 100,
  );
  return (
    <div className="space-y-6">
      <div className="grid sm:grid-cols-3 gap-4">
        {[
          ["Wardrobe used", percent + "%"],
          ["Worn entries", worn.length],
          ["Skipped purchases", lib.skips.length],
        ].map(([key, n]) => (
          <div key={key} className="card">
            <p>{key}</p>
            <h2>{n}</h2>
          </div>
        ))}
      </div>
      <div className="card">
        <h2>Cost per wear</h2>
        <p>
          Purchase price divided by distinct wear days. Only confirmed wears
          count.
        </p>
        {stats.reverse().map(({ item, count }) => (
          <div
            className="flex gap-3 items-center border-t pt-3 border-stone-200"
            key={item.id}
          >
            <Image
              src={item.src}
              width={44}
              height={55}
              alt=""
              className="rounded h-14 object-contain"
            />
            <div className="flex-1">
              {item.name}
              <small>{count} days</small>
            </div>
            <strong>
              {item.price != null && count
                ? "$" + (item.price / count).toFixed(2)
                : "—"}
            </strong>
          </div>
        ))}
      </div>
      <div className="card">
        <h2>Outfit history</h2>
        {!worn.length && (
          <p>Confirm a wear in your calendar to start tracking.</p>
        )}
        {worn.map((e) => (
          <p key={e.id}>
            {e.date} ·{" "}
            {pieces
              .filter((p) => e.ids.includes(p.id))
              .map((p) => p.name)
              .join(", ")}
          </p>
        ))}
        <Link className="inline-block underline" href="/calendar">
          Open calendar
        </Link>
      </div>
      <div className="card">
        <h2>Skipped purchases</h2>
        <p>
          Confirmed decisions · {"$"}
          {lib.skips.reduce((n, p) => n + p.price, 0).toFixed(2)} in listed
          prices
        </p>
        {lib.skips.map((p) => (
          <div key={p.id} className="flex justify-between">
            <span>{p.name}</span>
            <button
              className="underline"
              onClick={() =>
                update({
                  ...lib,
                  skips: lib.skips.filter((x) => x.id !== p.id),
                })
              }
            >
              Undo skip
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
