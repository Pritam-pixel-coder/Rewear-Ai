"use client";
import { Calendar, Revival, Analytics } from "./tracking";
import { useLibrary } from "../lib/library";
import { routes } from "./routes";
import { Stylist, Advisor } from "./advice";
import Link from "next/link";
export default function Modules({ section }: { section: string }) {
  const closet = useLibrary();
  return (
    <section className="space-y-6">
      <p className="label">
        {closet.lib.demo ? "Sample pieces included" : "Personal wardrobe"} ·{" "}
        {closet.pieces.length} pieces
      </p>
      <h1>{routes.find((r) => r.slug === section)?.name}</h1>
      {closet.error && <p role="alert">{closet.error}</p>}
      {!closet.ready ? (
        <p>Opening wardrobe…</p>
      ) : section === "analytics" ? (
        <Analytics closet={closet} />
      ) : !closet.pieces.length ? (
        <Link className="underline" href="/wardrobe">
          Add clothes to get started
        </Link>
      ) : section === "calendar" ? (
        <Calendar closet={closet} />
      ) : section === "revival" ? (
        <Revival closet={closet} />
      ) : section === "stylist" ? (
        <Stylist closet={closet} />
      ) : (
        <Advisor closet={closet} />
      )}
    </section>
  );
}
