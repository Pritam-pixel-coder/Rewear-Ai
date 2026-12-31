import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  createTryOnToken,
  isSameOrigin,
  verifyTryOnToken,
} from "../lib/clothsy.ts";
import { hashActor, isSafeHttpsUrl } from "../lib/security.ts";

test("try-on tokens enforce expiration, owner binding and integrity", () => {
  const secret = "synthetic_test_secret_not_real";
  const now = Date.parse("2026-12-31T12:00:00.000Z");
  const token = createTryOnToken("tryon_abc", "owner-1", secret, 60, now);

  assert.equal(verifyTryOnToken("tryon_abc", "owner-1", token, secret, now + 30_000), true);
  assert.equal(verifyTryOnToken("tryon_abc", "owner-1", token, secret, now + 61_000), false);
  assert.equal(verifyTryOnToken("tryon_abc", "owner-2", token, secret, now + 10_000), false);
  assert.equal(verifyTryOnToken("tryon_xyz", "owner-1", token, secret, now + 10_000), false);
  assert.equal(verifyTryOnToken("tryon_abc", "owner-1", token + "x", secret, now + 10_000), false);
  assert.equal(verifyTryOnToken("tryon_abc", "owner-1", "invalid", secret, now + 10_000), false);
  assert.equal(verifyTryOnToken("tryon_abc", "owner-1", "", secret, now + 10_000), false);
  assert.equal(verifyTryOnToken("tryon_abc", "owner-1", token, "other_secret", now + 10_000), false);
});

test("isSameOrigin blocks cross-site and malformed origins", () => {
  assert.equal(
    isSameOrigin(
      new Request("https://app.example/api/ai", {
        method: "POST",
        headers: {
          host: "app.example",
          origin: "https://app.example",
          "sec-fetch-site": "same-origin",
        },
      }),
    ),
    true,
  );
  assert.equal(
    isSameOrigin(
      new Request("https://app.example/api/ai", {
        method: "POST",
        headers: {
          host: "app.example",
          origin: "https://attacker.example",
        },
      }),
    ),
    false,
  );
  assert.equal(
    isSameOrigin(
      new Request("https://app.example/api/ai", {
        method: "POST",
        headers: {
          host: "app.example",
          "sec-fetch-site": "cross-site",
        },
      }),
    ),
    false,
  );
  assert.equal(
    isSameOrigin(
      new Request("https://app.example/api/ai", {
        method: "POST",
        headers: {
          host: "app.example",
          origin: "not-a-url",
        },
      }),
    ),
    false,
  );
});

test("isSafeHttpsUrl blocks non-HTTPS, credentials and private hosts", () => {
  assert.equal(isSafeHttpsUrl("https://api.clothsyai.fabricvton.com/results/1.jpg"), true);
  assert.equal(isSafeHttpsUrl("http://api.clothsyai.fabricvton.com/results/1.jpg"), false);
  assert.equal(isSafeHttpsUrl("javascript:alert(1)"), false);
  assert.equal(isSafeHttpsUrl("data:image/png;base64,AAAA"), false);
  assert.equal(isSafeHttpsUrl("https://user:pass@example.com/a.jpg"), false);
  assert.equal(isSafeHttpsUrl("https://localhost/a.jpg"), false);
  assert.equal(isSafeHttpsUrl("https://127.0.0.1/a.jpg"), false);
  assert.equal(isSafeHttpsUrl("https://10.0.0.1/a.jpg"), false);
  assert.equal(isSafeHttpsUrl("https://192.168.1.5/a.jpg"), false);
  assert.equal(isSafeHttpsUrl("https://172.16.0.2/a.jpg"), false);
  assert.equal(isSafeHttpsUrl("https://[::1]/a.jpg"), false);
  assert.equal(isSafeHttpsUrl("https://internal.local/a.jpg"), false);
});

test("hashActor hides raw user identifiers", () => {
  const uid = "123e4567-e89b-12d3-a456-426614174000";
  const hashed = hashActor(uid);
  assert.equal(hashed.length, 12);
  assert.match(hashed, /^[0-9a-f]{12}$/);
  assert.ok(!hashed.includes("123e4567"));
  assert.equal(hashed, hashActor(uid));
});

test("security headers, gitignore and static hygiene checks", () => {
  const nextConfig = fs.readFileSync("next.config.ts", "utf8");
  for (const required of [
    "Content-Security-Policy",
    "X-Content-Type-Options",
    "X-Frame-Options",
    "Referrer-Policy",
    "Cross-Origin-Opener-Policy",
    "Permissions-Policy",
    "Strict-Transport-Security",
    "poweredByHeader: false",
  ]) {
    assert.ok(nextConfig.includes(required), `Missing ${required} in next.config.ts`);
  }

  const gitignore = fs.readFileSync(".gitignore", "utf8");
  assert.match(gitignore, /^\.env\*$/m);

  const envExample = fs.readFileSync(".env.example", "utf8");
  assert.ok(!envExample.includes("clothsy_live_"));
  assert.ok(!envExample.includes("NEXT_PUBLIC_GEMINI"));
  assert.ok(!envExample.includes("NEXT_PUBLIC_CLOTHSY"));

  function walk(dir) {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(full));
      else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
    }
    return out;
  }

  for (const file of [...walk("app"), ...walk("components"), ...walk("lib")]) {
    const content = fs.readFileSync(file, "utf8");
    assert.ok(!content.includes("dangerouslySetInnerHTML"), `Unsafe HTML sink in ${file}`);
    assert.ok(!content.includes(".innerHTML"), `Unsafe innerHTML sink in ${file}`);
    assert.ok(!/\beval\(/.test(content), `Unsafe eval in ${file}`);
    assert.ok(!content.includes("new Function("), `Unsafe Function constructor in ${file}`);
    assert.ok(!content.includes("clothsy_live_"), `Hardcoded Clothsy key in ${file}`);
    assert.ok(!content.includes("NEXT_PUBLIC_GEMINI"), `Client-exposed Gemini key in ${file}`);
    assert.ok(!content.includes("NEXT_PUBLIC_CLOTHSY"), `Client-exposed Clothsy key in ${file}`);
  }
});

test("supabase setup enforces RLS, private storage and least-privilege RPC", () => {
  const sql = fs.readFileSync("supabase/setup.sql", "utf8");
  assert.match(sql, /alter table public\.wardrobes enable row level security/i);
  assert.match(sql, /alter table public\.ai_usage enable row level security/i);
  assert.match(sql, /revoke all on public\.ai_usage from anon,authenticated/i);
  assert.match(sql, /values\('garments','garments',false,/i);
  assert.match(sql, /set search_path=''/i);
  assert.match(sql, /revoke execute on function public\.reserve_ai\(\) from public,anon/i);
});
