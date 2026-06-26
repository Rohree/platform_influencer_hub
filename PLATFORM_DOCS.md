# PLATFORM – Influencer Hub: How It Works & Environment Setup

## What Is This App?

PLATFORM is a Next.js 15 web app that lets influencers create a professional media kit in minutes. A creator signs up, fills in their profile, uploads screenshots of their Instagram or TikTok analytics, and gets a shareable public link (`/[username]`) that brands can visit to see verified stats.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 15 (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS |
| Auth + Database | Supabase (PostgreSQL + Auth + Storage) |
| OCR | Google Cloud Vision API (`DOCUMENT_TEXT_DETECTION`) |
| Fonts | Montserrat + Inter (Google Fonts) |

---

## App Architecture

```
platv2/
├── src/
│   ├── app/
│   │   ├── page.tsx                  ← / (coming soon landing)
│   │   ├── layout.tsx                ← Root layout (fonts, metadata)
│   │   ├── globals.css               ← Global styles
│   │   ├── auth/
│   │   │   ├── page.tsx              ← /auth (sign in / sign up)
│   │   │   └── callback/route.ts     ← /auth/callback (OAuth redirect handler)
│   │   ├── setup/
│   │   │   ├── page.tsx              ← /setup (server wrapper)
│   │   │   └── SetupForm.tsx         ← Profile setup client form
│   │   ├── dashboard/
│   │   │   ├── page.tsx              ← /dashboard (stats overview)
│   │   │   ├── CopyButton.tsx        ← Copy-to-clipboard button
│   │   │   └── SignOutButton.tsx     ← Sign out button
│   │   ├── upload/
│   │   │   ├── page.tsx              ← /upload (server wrapper, loads existing screenshots)
│   │   │   └── UploadFlow.tsx        ← Multi-step analytics upload client
│   │   ├── [username]/
│   │   │   ├── page.tsx              ← /[username] (public media kit page)
│   │   │   └── not-found.tsx         ← 404 for unknown usernames
│   │   └── api/
│   │       ├── upload/route.ts       ← POST/DELETE screenshots to Supabase Storage
│   │       └── ocr/route.ts          ← POST images → Google Vision → parsed stats
│   ├── components/
│   │   └── AppShell.tsx              ← Sidebar + mobile nav layout wrapper
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── client.ts             ← Browser Supabase client
│   │   │   ├── server.ts             ← Server-side Supabase client (cookies)
│   │   │   └── types.ts              ← TypeScript types (Profile, Screenshot)
│   │   └── ocr/
│   │       └── parse-stats.ts        ← OCR text → MediaKitStats parser
│   └── middleware.ts                 ← Route guard (unauthenticated → /auth)
└── supabase/
    └── migrations/
        ├── 001_initial_schema.sql    ← profiles + screenshots tables, RLS, triggers
        └── 002_add_media_kit_data.sql← media_kit_data + setup_completed columns
```

---

## User Flow

### 1. Sign Up / Sign In (`/auth`)

- Email + password or Google OAuth.
- On Google OAuth, the user is redirected to `/auth/callback`, which exchanges the code for a session, then checks `profiles.setup_completed` to decide whether to send them to `/setup` or `/dashboard`.
- On email sign-up, the user gets a confirmation email. After confirming, sign in lands on `/dashboard`.
- A Supabase database trigger (`handle_new_user`) automatically creates a `profiles` row the moment `auth.users` gets a new row — deriving a username from the email prefix.

### 2. Profile Setup (`/setup`)

Requires auth. Collects:

| Field | Required | Notes |
|---|---|---|
| Display name | Yes | Up to 60 chars |
| Username | Yes | 3–30 chars, `[a-z0-9_]` only, unique, real-time availability check |
| Bio | No | Max 160 chars |
| Niches | Yes | At least one from a curated list of 22 options |
| Instagram handle | No | `@` prefix stripped automatically |
| TikTok handle | No | `@` prefix stripped automatically |
| Contact email | Conditional | At least one of email or WhatsApp required |
| WhatsApp number | Conditional | Include country code, e.g. `+27821234567` |

On save, `setup_completed` is set to `true` and the user is redirected to `/dashboard`. Revisiting `/setup` loads existing values (edit mode).

### 3. Dashboard (`/dashboard`)

Shows:

- Shareable media kit link with copy button.
- Analytics tiles pulled from `profiles.media_kit_data` (followers, views, interactions, likes, audience follower/non-follower split).
- Platform badge (Instagram or TikTok).
- Profile snapshot (username, handles, niches).
- Link to upload or update analytics.

### 4. Upload Analytics (`/upload`)

A 3-step wizard:

**Step 1 – Choose platform** — Instagram or TikTok.

**Step 2 – Screenshot guide** — The app tells the creator exactly which screens to screenshot:

- *Instagram:* Overview, Followers tab, Reach breakdown, Interactions breakdown.
- *TikTok:* Overview tab, Followers tab, Video views by audience, Profile activity.

**Step 3 – Upload screenshots** — Drag-and-drop or file picker (PNG/JPG/WEBP, multiple files).

On clicking **Analyse Screenshots →**:

1. Files are base64-encoded client-side.
2. Files are simultaneously uploaded to Supabase Storage (`screenshots` bucket, path `{userId}/{timestamp}.ext`) via `POST /api/upload`.
3. Base64 images are sent to `POST /api/ocr`.
4. The OCR route calls Google Cloud Vision `DOCUMENT_TEXT_DETECTION` on each image in parallel.
5. Raw text is parsed by `parse-stats.ts` into a `MediaKitStats` object per image, then all images are merged into one final stats object.

**Review screen** — Extracted numbers are editable before saving. Age ranges and gender split are shown read-only. Raw OCR text is available in a collapsible debug section.

On **Save to Kit →**, `profiles.media_kit_data` is updated with the final merged stats.

### 5. Public Media Kit (`/[username]`)

Publicly accessible — no auth required. Renders:

- Hero card: avatar initial, name, platform badge, username, bio, niche tags, social links.
- Analytics section: followers, views, interactions, likes, comments, shares, accounts reached, saves, viewers.
- Audience section: age range bars sorted by %, gender split bar.
- Reach breakdown: by audience (followers vs non-followers) + by content type (Stories/Reels/Posts).
- Engagement breakdown: same breakdown for interactions.
- Profile Activity (Instagram only): total, visits, link taps.
- **Work With Me** CTA button (email + WhatsApp) — only shown if contact details exist.
- Footer with PLATFORM branding.

---

## OCR Pipeline Detail

`src/lib/ocr/parse-stats.ts` handles all parsing logic:

- **Platform detection** — keywords like `post views`, `est. rewards`, `accounts reached`, `non-followers` differentiate Instagram vs TikTok.
- **Page type detection** — identifies which analytics tab the screenshot shows (`ig_followers`, `ig_views`, `ig_interactions`, `ig_age_gender`, `tt_overview`, `tt_viewers`). This prevents misassigning audience % breakdowns.
- **Number parsing** — handles `168K`, `3.5M`, `2,414` formats.
- **Follower detection** — finds the standalone "Followers" label (not bullet-point audience % rows) and reads the adjacent number.
- **Age ranges** — parses both Instagram format (`18-24 30.2%` on one line) and TikTok format (`18 - 24` then `7.8%` on the next line).
- **Gender split** — Instagram uses Men/Women; TikTok uses Male/Female. Missing gender is inferred from the other.
- **Audience breakdown** — finds `• Followers 31.6%` / `• Non-followers 68.4%` patterns, only within the correct page section.
- **Content breakdown** — finds Stories/Reels/Posts percentages under a "By content type" heading.
- **Merging** — `mergeStats()` combines multiple images by taking the first non-zero / non-null value from each field.

---

## Database Schema

### `profiles` table

| Column | Type | Notes |
|---|---|---|
| `id` | UUID | FK to `auth.users`, cascade delete |
| `username` | TEXT | Unique, URL-safe |
| `name` | TEXT | Display name |
| `bio` | TEXT | Optional |
| `niches` | TEXT[] | Array of niche strings |
| `instagram_handle` | TEXT | Without `@` |
| `tiktok_handle` | TEXT | Without `@` |
| `contact_email` | TEXT | For "Work With Me" |
| `whatsapp_number` | TEXT | E.164 format |
| `followers` | INTEGER | Legacy column (pre-OCR) |
| `avg_likes` | INTEGER | Legacy column |
| `avg_comments` | INTEGER | Legacy column |
| `avg_views` | INTEGER | Legacy column |
| `media_kit_data` | JSONB | Full `MediaKitStats` object |
| `setup_completed` | BOOLEAN | Set true after first `/setup` submit |
| `created_at` | TIMESTAMPTZ | Auto |
| `updated_at` | TIMESTAMPTZ | Auto (trigger) |

### `screenshots` table

| Column | Type | Notes |
|---|---|---|
| `id` | UUID | PK |
| `profile_id` | UUID | FK to `profiles` |
| `platform` | TEXT | `instagram` / `tiktok` / `other` |
| `storage_path` | TEXT | Path in Storage bucket |
| `public_url` | TEXT | Public URL |
| `ocr_raw` | JSONB | Raw Vision API response |
| `ocr_stats` | JSONB | Parsed stats for this screenshot |
| `is_active` | BOOLEAN | Whether shown on media kit |

### Row Level Security

- **Profiles:** public SELECT, owner-only UPDATE.
- **Screenshots:** public SELECT, owner-only INSERT/UPDATE/DELETE.
- **Storage** (`screenshots` bucket): set to **public** — files are accessible by public URL without signing.

---

## Middleware (Route Guards)

`src/middleware.ts` runs on `/auth`, `/setup/**`, `/dashboard/**`:

- Unauthenticated user on `/dashboard` or `/setup` → redirect to `/auth`.
- Authenticated user on `/auth` → redirect to `/dashboard`.

---

## Environment Setup

### Prerequisites

- Node.js 18+
- A [Supabase](https://supabase.com) project
- A [Google Cloud](https://console.cloud.google.com) project with the **Cloud Vision API** enabled and a service account with a JSON key

### 1. Install dependencies

```bash
npm install
```

### 2. Create `.env.local`

Create the file at the project root (copy from below and fill in your values):

```env
# ─── Supabase ───────────────────────────────────────────────
# Found in: Supabase Dashboard → Project Settings → API
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>

# ─── Google Cloud Vision ────────────────────────────────────
# Found in: Google Cloud Console → IAM & Admin → Service Accounts → Keys
GOOGLE_CLOUD_PROJECT_ID=<your-gcp-project-id>
GOOGLE_CLOUD_CLIENT_EMAIL=<service-account-email>@<project>.iam.gserviceaccount.com
# Copy the "private_key" value from your service account JSON exactly.
# Keep \n as literal characters — do NOT use real newlines.
GOOGLE_CLOUD_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"

# ─── App ────────────────────────────────────────────────────
# Used for generating public media kit URLs
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

> **`SUPABASE_SERVICE_ROLE_KEY` security note:** This key bypasses RLS. It is only used server-side (in API routes and the upload page server component). It is never exposed to the browser. Never prefix it with `NEXT_PUBLIC_`.

### 3. Apply database migrations

In your Supabase project, go to **SQL Editor** and run the two migration files in order:

1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_add_media_kit_data.sql`

### 4. Create the Storage bucket

In the Supabase Dashboard → **Storage** → **New bucket**:

- **Name:** `screenshots`
- **Public:** `true` (so public URLs work without signing)

> The API route (`/api/upload`) will auto-create the bucket if it doesn't exist, but creating it manually via the dashboard ensures the correct public setting is applied.

### 5. Enable Google OAuth (optional)

In Supabase Dashboard → **Authentication** → **Providers** → **Google**:

- Enable Google provider.
- Create OAuth credentials in Google Cloud Console (Web application).
- Set the redirect URI to: `https://<your-project-ref>.supabase.co/auth/v1/callback`
- Paste the Client ID and Secret into Supabase.

### 6. Enable Google Cloud Vision API

In Google Cloud Console:

1. Go to **APIs & Services → Library**.
2. Search for "Cloud Vision API" and enable it.
3. Go to **IAM & Admin → Service Accounts**.
4. Create a service account, give it the **Cloud Vision API User** role.
5. Create a JSON key for the service account.
6. Copy the `private_key` and `client_email` values into `.env.local` (keep `\n` as literal characters in the private key).

### 7. Run the development server

```bash
npm run dev
```

App runs at `http://localhost:3000`.

### 8. Production deployment

Set `NEXT_PUBLIC_APP_URL` to your production domain (e.g. `https://thaplatform.com`).

All five environment variables must be set in your hosting provider's environment (Vercel, Railway, etc.).

---

## Key Files Reference

| File | Purpose |
|---|---|
| `src/middleware.ts` | Route protection (auth gates) |
| `src/app/auth/callback/route.ts` | OAuth code exchange + setup/dashboard routing |
| `src/app/setup/SetupForm.tsx` | Profile creation/editing form with real-time username check |
| `src/app/upload/UploadFlow.tsx` | Multi-step analytics upload wizard |
| `src/app/api/ocr/route.ts` | Google Vision OCR endpoint |
| `src/app/api/upload/route.ts` | Screenshot storage upload/delete endpoint |
| `src/lib/ocr/parse-stats.ts` | Full OCR text parser + merger |
| `src/lib/supabase/types.ts` | TypeScript types for `Profile` and `Screenshot` |
| `src/components/AppShell.tsx` | Sidebar + mobile nav shell used by dashboard/upload/setup |
| `src/app/[username]/page.tsx` | Public media kit page |
| `supabase/migrations/` | All database schema (run these to set up a new project) |
