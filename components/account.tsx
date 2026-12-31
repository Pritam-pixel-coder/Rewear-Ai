"use client";
import { useState } from "react";
import { clearLibraryCache, db, useLibrary } from "../lib/library";
import { Button } from "./ui/button";
import Link from "next/link";
export default function Account({ settings }: { settings: boolean }) {
  const { lib, update, ready, owner, error } = useLibrary();
  const [msg, say] = useState("");
  return (
    <section className="space-y-6 max-w-lg">
      <p className="label">{owner ? "Private account" : "Browser profile"}</p>
      <h1>{settings ? "Settings" : owner ? "My account" : "Sign in"}</h1>
      {error && <p role="alert">{error}</p>}
      {settings && ready ? (
        <form
          className="space-y-5"
          onSubmit={async (e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            if (
              await update({
                ...lib,
                nickname: String(data.get("nickname")).trim(),
                style: String(data.get("style")),
                demo: data.has("demo"),
              })
            ) {
              say("Preferences saved.");
              location.reload();
            }
          }}
        >
          <label>
            Display name
            <input name="nickname" defaultValue={lib.nickname} maxLength={32} />
          </label>
          <label>
            Style preferences
            <input
              name="style"
              defaultValue={lib.style}
              maxLength={120}
              placeholder="Minimal, smart, navy…"
            />
          </label>
          <label>
            <input type="checkbox" name="demo" defaultChecked={lib.demo} />{" "}
            Include sample wardrobe in recommendations and tracking
          </label>
          <Button>Save preferences</Button>{" "}
          <Link className="underline" href="/login">
            Account
          </Link>
        </form>
      ) : (
        !settings &&
        (!db ? (
          <>
            <p>
              Cloud sign-in needs Supabase configuration. You can use the
              wardrobe on this device. Anyone with this browser profile can
              access local items.
            </p>
            <Button asChild>
              <Link href="/wardrobe">Continue locally</Link>
            </Button>
          </>
        ) : owner ? (
          <Button
            onClick={async () => {
              const result = await db!.auth.signOut();
              if (result.error) say("Sign-out failed. Please retry.");
              else {
                clearLibraryCache();
                location.replace("/");
              }
            }}
          >
            Sign out
          </Button>
        ) : (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const email = String(new FormData(e.currentTarget).get("email"));
              say("Sending…");
              const result = await db!.auth.signInWithOtp({
                email,
                options: { emailRedirectTo: location.origin + "/login" },
              });
              say(
                result.error
                  ? "Cannot send link. Check your address and try again."
                  : "Check your email for a sign-in link.",
              );
            }}
          >
            <label>
              Email
              <input type="email" required name="email" />
            </label>
            <Button>Send sign-in link</Button>
          </form>
        ))
      )}
      <p role="status">{msg}</p>
      <p>
        Delete individual photos from My Wardrobe or Virtual Studio. Temporary
        Clothsy uploads and preview links expire after 24 hours, and saved
        Studio looks stay private to your profile on this device.
      </p>
    </section>
  );
}
