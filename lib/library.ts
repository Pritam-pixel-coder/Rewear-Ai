"use client";
import { createClient } from "@supabase/supabase-js";
import { get, set } from "idb-keyval";
import { useState, useEffect, useRef } from "react";
import { samples, type Piece } from "./catalog";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const db = url && key ? createClient(url, key) : null;
export type Entry = { date: string; ids: string[]; worn: boolean; id: string };
export type Library = {
  items: Piece[];
  favorites: string[];
  events: Entry[];
  skips: { name: string; price: number; id: string }[];
  demo: boolean;
  style: string;
  nickname: string;
};
const empty: Library = {
  items: [],
  favorites: [],
  events: [],
  skips: [],
  demo: true,
  style: "",
  nickname: "",
};
export function today() {
  const d = new Date();
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
export function useLibrary() {
  const [lib, save] = useState(empty),
    [owner, user] = useState(""),
    [ready, enable] = useState(false),
    [error, report] = useState("");
  const revision = useRef(0),
    lock = useRef(false);
  useEffect(() => {
    let live = true;
    const urls: string[] = [];
    async function load() {
      const uid = (await db?.auth.getSession())?.data.session?.user.id;
      let state: Library;
      if (db && uid) {
        const { data, error } = await db
          .from("wardrobes")
          .select("data,revision")
          .eq("owner", uid)
          .maybeSingle();
        if (error) throw error;
        revision.current = data?.revision ?? 0;
        state = { ...empty, demo: false, ...data?.data };
        for (const item of state.items) {
          if (!live) return;
          const result = await db.storage
            .from("garments")
            .download(uid + "/" + item.id);
          if (!live) return;
          if (result.error) throw result.error;
          item.src = URL.createObjectURL(result.data);
          urls.push(item.src);
        }
      } else state = { ...empty, ...(await get("wardrobe")) };
      if (live) {
        save(state);
        user(uid ?? "");
        enable(true);
      }
    }
    load().catch(() =>
      report("Could not open your wardrobe. Check storage and reload."),
    );
    return () => {
      live = false;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);
  async function update(next: Library) {
    if (!ready || lock.current) return false;
    lock.current = true;
    try {
      let warning = "";
      if (owner && db) {
        const bucket = db.storage.from("garments");
        const added = next.items.find(
          (x) => !lib.items.some((y) => y.id === x.id),
        );
        if (added) {
          const blob = await (await fetch(added.src)).blob();
          const { error } = await bucket.upload(owner + "/" + added.id, blob);
          if (error) throw error;
        }
        const data = {
          ...next,
          items: next.items.map((p) => ({ ...p, src: "" })),
        };
        const table = db.from("wardrobes");
        const result = await (
          revision.current
            ? table
                .update({ data, revision: revision.current + 1 })
                .eq("owner", owner)
                .eq("revision", revision.current)
            : table.insert({ owner, data })
        )
          .select("revision")
          .single();
        if (result.error) {
          if (added) await bucket.remove([owner + "/" + added.id]);
          throw result.error;
        }
        revision.current = result.data.revision;
        const removed = lib.items
          .filter((p) => !next.items.some((n) => n.id === p.id))
          .map((p) => owner + "/" + p.id);
        if (removed.length && (await bucket.remove(removed)).error)
          warning = "Item removed but private image cleanup failed.";
      } else await set("wardrobe", next);
      save(next);
      report(warning);
      return true;
    } catch {
      report(
        "Could not save changes. Reload and check your connection or storage.",
      );
      return false;
    } finally {
      lock.current = false;
    }
  }
  return {
    lib,
    update,
    error,
    ready,
    owner,
    pieces: [...lib.items, ...(lib.demo ? samples : [])],
  };
}
export async function ask(payload: object) {
  const token = (await db?.auth.getSession())?.data.session?.access_token;
  if (!token) return null;
  const result = await fetch("/api/ai", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!result.ok) return null;
  return result.json();
}
