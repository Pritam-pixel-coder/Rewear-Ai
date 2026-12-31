# ReWear AI

An intelligent wardrobe assistant and virtual try-on studio built for **HackTheFashion Global ’26**. ReWear AI helps users wear more of the clothes they already own, preview outfits with **Clothsy AI**, evaluate potential purchases before buying, and track wardrobe usage over time.

It works out of the box in **local mode** (browser IndexedDB + static sample catalog) and connects to **Supabase**, **Google Gemini**, and **Clothsy AI** when configured.

---

## Features

- **Editorial Dashboard (`/` & `/dashboard`):** Asymmetric bento layout with an auto-rotating **Outfit of the day** hero carousel (`3.5s` interval with animated crossfade/slide transitions), live **Your Atelier** stats (`Pieces`, `Favorites`, `Worn`), quick-launch tiles for Virtual Studio and Purchase Advisor, and a filterable wardrobe preview.
- **My Wardrobe (`/wardrobe`):** Full searchable and filterable garment catalog (`All`, `Tops`, `Bottoms`, `Outerwear`, `Shoes`, `Accessories`, `Favorites`). Upload garment photos (JPEG/PNG/WebP up to 4 MB) with automatic local color estimation, optional **Gemini AI** auto-tagging, inline editing, wear logging, and deletion.
- **AI Stylist (`/stylist`):** Conversational outfit suggestions tailored to occasion, weather (`Auto`, `Warm`, `Cold`, `Rainy`), style preferences, and extra budget. Uses deterministic local rules by default, or **Gemini** when signed in and opted in. Every recommended outfit links directly to **Plan for today** and **Try full fit in Studio**.
- **Virtual Studio (`/studio`):** Live **Clothsy AI** (`clothsy-ai` SDK) virtual try-on studio supporting:
  - **Single piece** and **Combine style** modes (pick multiple garments ordered automatically: `Bottoms` → `Tops` → `Outerwear` → `Shoes` → `Accessories`).
  - Automatic loading of full outfits from AI Stylist, Revival, Calendar, and Purchase Advisor (including unpurchased candidate pieces).
  - Required **18+ adult confirmation and photo processing consent** before submission.
  - Client-side photo downscaling (`<= 1600px` JPEG, metadata stripped) using `blob:` preview URLs.
  - Cancellable `Preparing` → `Uploading` → `Processing` → `Complete` / `Failed` workflow, step-by-step chaining pills, side-by-side **Compare** / **Single view**, and immediate photo/saved-look deletion.
  - Clear labeling of sample pieces and simulated-fit limitations (no body modification, appearance scoring, or fit guarantees).
- **Purchase Advisor (`/shopping`):** Evaluates a candidate garment photo against your wardrobe and computes a deterministic **0–100 compatibility index**:
  - Compatibility (`40%`)
  - Versatility (`30%`)
  - Seasonality (`15%`)
  - Uniqueness (`15%`)
  - Flags similar existing pieces, generates compatible 3-piece outfit combinations (previewable in Studio with the candidate item included), and lets you explicitly record skipped purchases for analytics.
- **Wardrobe Revival (`/revival`):** Surfaces the least-worn pieces sorted by distinct wear days and last worn date, paired with rotating outfit ideas.
- **Outfit Calendar (`/calendar`):** Monthly calendar to plan outfits, build custom combinations, mark looks as worn, or remove entries.
- **Analytics (`/analytics`):** Tracks wardrobe utilization percentage, worn entries, **cost per wear** (purchase price divided by distinct confirmed wear days), outfit history, and explicitly confirmed skipped purchases.
- **Settings (`/settings`) & Account (`/login`):** Display name, style preferences, toggle to include/exclude sample pieces from calculations, and Supabase email magic-link sign-in / sign-out.

---

## Tech Stack

- **Framework:** Next.js `16.5.1` (App Router, Turbopack), React `19.3.1`, strict TypeScript `5.9.3`
- **Styling & Motion:** Tailwind CSS `4.3.5`, `framer-motion`, `lucide-react`, `@radix-ui/react-slot`, `class-variance-authority`, `tailwind-merge`
- **Typography:** Playfair Display Variable & Inter Variable (`@fontsource-variable/*`)
- **Theme:** Warm porcelain glassmorphism with forest (`#203c32`), sage (`#a8b5a2`), ivory (`#f5f3ed`), sand (`#d9c9b6`), and champagne-brass accents; floating glass pill top bar on desktop and slide-over drawer on mobile
- **Storage & Auth:** Browser `idb-keyval` (local mode) and Supabase (`@supabase/supabase-js`) Postgres with RLS + owner-prefixed private `garments` Storage bucket
- **AI & Try-On:** Google Gemini REST API (with model fallback) & official `clothsy-ai` (`0.1.1`) TypeScript SDK
- **Validation & Testing:** Zod `4.6.7`, ESLint `9`, Node built-in test runner (`node --test`), Playwright (`tests/smoke.mjs`)

---

## Project Structure

```text
app/
  api/
    ai/route.ts         # Authenticated Gemini tagging & outfit recommendation endpoint
    studio/route.ts     # Authenticated Clothsy AI try-on start, chaining & polling endpoint
  [section]/page.tsx    # Static-param section router (/dashboard, /wardrobe, /studio, etc.)
  globals.css           # Glassmorphism theme, floating topbar, bento grid & responsive rules
  layout.tsx            # Root shell, fonts & navigation
  loading.tsx           # Loading state
  page.tsx              # Home dashboard route
components/
  ui/button.tsx         # Shared pill button primitive
  account.tsx           # Settings & Supabase magic-link auth
  advice.tsx            # AI Stylist, Purchase Advisor & Outfit cards
  dashboard.tsx         # Bento hero carousel, Atelier stats, wardrobe grid & item modals
  fields.tsx            # Garment attribute form & Gemini photo tagging trigger
  modules.tsx           # Wrapper for Stylist, Advisor, Revival, Calendar & Analytics
  photo.tsx             # Garment photo input with local center-color estimation
  routes.ts             # Route definitions and metadata
  sidebar.tsx           # Floating glass topbar (desktop) & slide-over drawer (mobile)
  studio.tsx            # Virtual Studio (Single piece, Combine style, Clothsy lifecycle)
  tracking.tsx          # Wardrobe Revival, Outfit Calendar & Analytics
lib/
  catalog.ts            # Piece type & static sample catalog
  clothsy.ts            # Server-only Clothsy client, HMAC tokens, same-origin & error mapping
  color.ts              # Local dominant color estimator
  library.ts            # useLibrary hook (IndexedDB / Supabase with cache) & ask() helper
  outfits.ts            # Deterministic local stylist & 0–100 compatibility scoring
  studio.ts             # Studio capabilities, validation, photo resizing & fit sequencing
supabase/
  setup.sql             # Schema, RLS policies, private Storage bucket & reserve_ai() RPC
tests/
  base.mjs              # Project structure & strict TS check
  outfits.test.mjs      # Scoring, stylist & color unit tests
  studio.test.mjs       # Magic-byte, capability, token, chaining & Clothsy SDK mock tests
  smoke.mjs             # Playwright desktop (1360px) & mobile (390px) E2E checks
```

---

## Getting Started

### Prerequisites
- Node.js `24`
- npm

### Installation & Local Development

```bash
git clone https://github.com/Pritam-pixel-coder/Rewear-Ai.git
cd Rewear-Ai
npm ci
npm run dev
```

Open **http://localhost:3000**. Without environment variables, ReWear AI runs in **local mode** using browser IndexedDB and the static sample catalog. Local data stays on the current browser origin and has no account isolation on shared devices.

### Environment Variables

Copy `.env.example` to `.env` (never commit `.env*` files):

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
CLOTHSY_API_KEY=
```

| Variable | Exposure | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Client & Server | Supabase project URL for auth, wardrobes, and private storage |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client & Server | Supabase publishable/anonymous key (enforced by RLS) |
| `GEMINI_API_KEY` | Server only | Google Gemini API key for `/api/ai` tagging and styling |
| `GEMINI_MODEL` | Server only | Preferred Gemini model (falls back to `gemini-3.1-flash-lite`, `gemini-3-flash-preview`, `gemini-flash-lite-latest` on `503`/`404`/`429`) |
| `CLOTHSY_API_KEY` | Server only | Clothsy AI API key for `/api/studio` virtual try-ons and HMAC polling tokens |

For full staging setup, apply `supabase/setup.sql` once in your Supabase SQL Editor and follow [DEPLOY.md](DEPLOY.md).

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server on port `3000` |
| `npm run build` | Create an optimized production build |
| `npm start` | Start the production server |
| `npm test` | Run unit tests (`tests/base.mjs` and `tests/*.test.mjs`) |
| `npm run check` | Run `eslint .`, `tsc --noEmit`, `npm test`, and `next build` |
| `npm run smoke` | Run Playwright E2E smoke tests against `http://localhost:3000` (set `CHROMIUM` if your browser executable differs from `/usr/bin/chromium`) |

---

## API Routes & Security

- **`POST /api/ai`:** Requires a Supabase Bearer JWT, validates payloads with Zod and image magic bytes (`jpeg`/`png`/`webp`), enforces the database-backed `reserve_ai()` rate limit (`8` calls/minute per user), unwraps array-wrapped Gemini JSON responses, and verifies every returned outfit ID belongs to the submitted catalog with unique categories.
- **`POST /api/studio` & `GET /api/studio`:** Requires a Supabase Bearer JWT, checks same-origin headers on `POST`, enforces `reserve_ai()`, requires `adultConsent === "true"`, validates JPEG/PNG magic bytes (`<= 4 MB`), resolves garments server-side (or validates uploaded Purchase Advisor candidate photos), binds polling/chaining tokens to the owner UUID via HMAC-SHA256 with a domain-separated key derived from `CLOTHSY_API_KEY`, and enforces `https:` on returned `resultUrl` values.
- **HTTP Headers (`next.config.ts`):** Sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.
- **Clothsy Capabilities (`clothsy-ai` v1):** Supports single JPEG/PNG garment try-on per request with mandatory consent. Multi-garment outfits are applied sequentially via verified server-side job chaining. Temporary Clothsy uploads and result URLs auto-expire after **24 hours** (no programmatic `DELETE` endpoint exists in v1); deleting your photo or saved looks removes them from ReWear immediately.

See [PRD.md](PRD.md), [ARCHITECTURE.md](ARCHITECTURE.md), [TASKS.md](TASKS.md), and [DEPLOY.md](DEPLOY.md) for product requirements, architecture notes, milestones, and deployment steps.

---

## Preview Photography

Everlane garment catalog and Jenni Kayne editorial photography are temporary visual references. Replace with cleared assets or obtain permission before distribution. No affiliation is implied.

* [56.jpg — Italian Splittable ReWool Overcoat | Toffee](https://cdn.shopify.com/s/files/1/0623/7916/3734/files/F-OTWR-SPW-CT-OVR-TOF0.jpg?v=1797021620)
* [61.jpg — Long-Sleeve Henley in Ultrasoft Merino | Bone/ Black](https://cdn.shopify.com/s/files/1/0623/7916/3734/files/F-SWTR-UFM-HNLY-LS-BNSTRP0.jpg?v=1797021756)
* [248.jpg — The Penny Loafer | Black](https://cdn.shopify.com/s/files/1/0623/7916/3734/files/b61020a1_ad94.jpg?v=1753411731)
* [52.jpg — Logo Cropped Sweatshirt | Bone](https://cdn.shopify.com/s/files/1/0623/7916/3734/files/F-SWTS-OLF-ICON-CR-BNE0.jpg?v=1796926232)
* [41.jpg — Logo Sweatpant | Black](https://cdn.shopify.com/s/files/1/0623/7916/3734/files/M-BTM-OLF-ICON-PANT-BLK0.jpg?v=1796926591)
* [57.jpg — High-V Sweater Vest in Fine Cashmere | Black](https://cdn.shopify.com/s/files/1/0623/7916/3734/files/F-SWTR-ECM-VNCK-VST-BLK0.jpg?v=1797021730)
* [239.jpg — The Studio Slingback Flat | Saddle Brown Suede](https://cdn.shopify.com/s/files/1/0623/7916/3734/files/80db0823_1d20.jpg?v=1753411941)
* [63.jpg — Italian Splittable ReWool Overcoat | Charcoal](https://cdn.shopify.com/s/files/1/0623/7916/3734/files/F-OTWR-SPW-CT-OVR-CHAR0.jpg?v=1797021595)
* [59.jpg — Oversized Boxy Crew in Fine Cashmere | Celestial Navy](https://cdn.shopify.com/s/files/1/0623/7916/3734/files/F-SWTR-ECA-BXY-CRW-CEL0.jpg?v=1797021660)
* [58.jpg — Oversized Boxy Crew in Fine Cashmere | Wild Clover](https://cdn.shopify.com/s/files/1/0623/7916/3734/files/F-SWTR-ECA-BXY-CRW-CLVR0.jpg?v=1797021695)
* [275.jpg — Paloma Pant](https://cdn.shopify.com/s/files/1/0565/1234/8333/files/Paloma-Pant-White-1.jpg?v=1762183811)
* [272.jpg — Hastings Skirt](https://cdn.shopify.com/s/files/1/0565/1234/8333/files/hastings-skirt-black.jpg?v=1772151362)
* [261.jpg — Boyd Cashmere Sweater](https://cdn.shopify.com/s/files/1/0565/1234/8333/files/BOYD-CASHMERE-SWEATER-IVORY.png?v=1795046360)
