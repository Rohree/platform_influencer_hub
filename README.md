# PLATFORM – Influencer Hub

A full-stack web app that lets influencers build a professional media kit in minutes. Upload your Instagram or TikTok analytics screenshots, and PLATFORM extracts your stats automatically using OCR — giving you a shareable link brands can visit to see your verified numbers.

---

## Features

- **Magic media kit link** — every creator gets a public `/@username` page with a dark, brand-ready design
- **OCR-powered analytics** — screenshot your analytics; the app reads the numbers automatically via Google Cloud Vision
- **Instagram + TikTok support** — detects the platform and page type from the screenshot layout
- **Editable stats** — review and correct any OCR misreads before saving
- **Audience demographics** — age range bars, gender split, follower vs. non-follower reach
- **Work With Me CTA** — brands can contact via email or WhatsApp directly from the media kit
- **Google OAuth + email auth** — powered by Supabase Auth
- **Responsive** — sidebar on desktop, bottom nav on mobile

---

## Tech Stack

| | |
|---|---|
| Framework | Next.js 15 (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS |
| Database + Auth | Supabase (PostgreSQL + GoTrue) |
| File Storage | Supabase Storage |
| OCR | Google Cloud Vision API |
| Fonts | Montserrat + Inter (Google Fonts) |

---

## Screenshots

### Auth Page
Split-panel sign-in with email/password and Google OAuth.

### Setup Flow
Profile form with real-time username availability check, niche picker, and contact details.

### Dashboard
Analytics tiles, shareable kit link with copy button, and profile snapshot.

### Upload Flow
3-step wizard: choose platform → screenshot guide → drag-and-drop upload → OCR review.

### Public Media Kit (`/@username`)
Dark-themed public page with analytics, audience demographics, reach/engagement breakdowns, and a "Work With Me" CTA.

---

## Project Structure

```
platv2/
├── src/
│   ├── app/
│   │   ├── page.tsx                    # / (landing)
│   │   ├── layout.tsx                  # Root layout + fonts
│   │   ├── globals.css
│   │   ├── auth/
│   │   │   ├── page.tsx                # Sign in / sign up
│   │   │   └── callback/route.ts       # OAuth redirect handler
│   │   ├── setup/
│   │   │   ├── page.tsx                # Server wrapper (loads profile)
│   │   │   └── SetupForm.tsx           # Profile form (client)
│   │   ├── dashboard/
│   │   │   ├── page.tsx                # Stats overview (server)
│   │   │   ├── CopyButton.tsx
│   │   │   └── SignOutButton.tsx
│   │   ├── upload/
│   │   │   ├── page.tsx                # Server wrapper (lists existing screenshots)
│   │   │   └── UploadFlow.tsx          # Upload wizard (client)
│   │   ├── [username]/
│   │   │   ├── page.tsx                # Public media kit page
│   │   │   └── not-found.tsx
│   │   └── api/
│   │       ├── upload/route.ts         # POST / DELETE screenshots → Supabase Storage
│   │       └── ocr/route.ts            # POST images → Google Vision → parsed stats
│   ├── components/
│   │   └── AppShell.tsx                # Collapsible sidebar + mobile bottom nav
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── client.ts               # Browser Supabase client
│   │   │   ├── server.ts               # Server Supabase client (cookie-based)
│   │   │   └── types.ts                # Profile + Screenshot TypeScript types
│   │   └── ocr/
│   │       └── parse-stats.ts          # OCR text → MediaKitStats parser + merger
│   └── middleware.ts                   # Route guard (unauthenticated → /auth)
└── supabase/
    └── migrations/
        ├── 001_initial_schema.sql      # profiles + screenshots tables, RLS, triggers
        └── 002_add_media_kit_data.sql  # media_kit_data + setup_completed columns
```

---

## Getting Started

### Prerequisites

- **Node.js** 18+
- A **[Supabase](https://supabase.com)** project (free tier works)
- A **[Google Cloud](https://console.cloud.google.com)** project with the Cloud Vision API enabled

### 1. Clone and install

```bash
git clone git@github.com:Rohree/platform_influencer_hub.git
cd platform_influencer_hub
npm install
```

### 2. Set up environment variables

Create `.env.local` in the project root:

```env
# ─── Supabase ───────────────────────────────────────────────
# Supabase Dashboard → Project Settings → API
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>

# ─── Google Cloud Vision ────────────────────────────────────
# Google Cloud Console → IAM & Admin → Service Accounts → Keys
GOOGLE_CLOUD_PROJECT_ID=<your-gcp-project-id>
GOOGLE_CLOUD_CLIENT_EMAIL=<service-account>@<project>.iam.gserviceaccount.com
# Paste the private_key from your service account JSON — keep \n as literal characters
GOOGLE_CLOUD_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"

# ─── App ────────────────────────────────────────────────────
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

> `SUPABASE_SERVICE_ROLE_KEY` bypasses Row Level Security. It is only used server-side and is never sent to the browser. Never prefix it with `NEXT_PUBLIC_`.

### 3. Run database migrations

In your Supabase project, open the **SQL Editor** and run the two migration files in order:

```
supabase/migrations/001_initial_schema.sql
supabase/migrations/002_add_media_kit_data.sql
```

This creates the `profiles` and `screenshots` tables, indexes, RLS policies, and the trigger that auto-creates a profile row when a new user signs up.

### 4. Create the Storage bucket

In Supabase Dashboard → **Storage** → **New bucket**:

| Setting | Value |
|---|---|
| Name | `screenshots` |
| Public | `true` |

Setting it to public means uploaded screenshots are accessible via a plain URL without signed tokens.

### 5. Set up Google Cloud Vision

1. In [Google Cloud Console](https://console.cloud.google.com), go to **APIs & Services → Library** and enable the **Cloud Vision API**.
2. Go to **IAM & Admin → Service Accounts** and create a service account.
3. Grant it the **Cloud Vision API User** role.
4. Click the service account → **Keys** → **Add Key → JSON**.
5. Open the downloaded JSON and copy:
   - `client_email` → `GOOGLE_CLOUD_CLIENT_EMAIL`
   - `private_key` → `GOOGLE_CLOUD_PRIVATE_KEY` (keep `\n` as literal characters)
   - `project_id` → `GOOGLE_CLOUD_PROJECT_ID`

### 6. (Optional) Enable Google OAuth

1. In [Google Cloud Console](https://console.cloud.google.com) → **APIs & Services → Credentials** → **Create Credentials → OAuth 2.0 Client ID** (Web application).
2. Add the authorized redirect URI:
   ```
   https://<your-project-ref>.supabase.co/auth/v1/callback
   ```
3. Copy the Client ID and Secret.
4. In Supabase Dashboard → **Authentication → Providers → Google**, enable it and paste the credentials.

### 7. Start the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## How It Works

### Authentication Flow

```
/auth  →  email/password  →  /dashboard
       →  Google OAuth    →  /auth/callback
                               ↓
                         profile.setup_completed?
                               ├── yes → /dashboard
                               └── no  → /setup
```

A Supabase database trigger (`handle_new_user`) fires on every new `auth.users` insert and automatically creates a `profiles` row, deriving a username from the email prefix with a random suffix to avoid collisions.

The middleware (`src/middleware.ts`) protects `/dashboard` and `/setup` — unauthenticated requests are redirected to `/auth`.

### Analytics Upload & OCR

```
User uploads screenshots
        ↓
Browser base64-encodes each file
        ↓
Parallel requests:
  ├── POST /api/upload   → file saved to Supabase Storage (screenshots/{userId}/{timestamp}.ext)
  └── POST /api/ocr      → base64 sent to Google Cloud Vision DOCUMENT_TEXT_DETECTION
        ↓
Per-image: raw text → parseStats() → MediaKitStats
        ↓
All images merged with mergeStats() (first non-zero value wins per field)
        ↓
User reviews + edits extracted numbers
        ↓
profiles.media_kit_data updated in Supabase
```

### OCR Parser (`src/lib/ocr/parse-stats.ts`)

The parser handles both Instagram and TikTok analytics screen layouts:

- **Platform detection** — keywords like `post views`, `accounts reached`, `non-followers` identify the platform.
- **Page type detection** — identifies which analytics tab the screenshot shows (`ig_followers`, `ig_views`, `ig_interactions`, `ig_age_gender`, `tt_overview`, `tt_viewers`) so breakdowns are assigned to the correct field.
- **Number parsing** — handles `168K`, `3.5M`, `2,414` and plain integer formats.
- **Follower detection** — distinguishes the standalone "Followers" total label from bullet-point audience percentage rows.
- **Age ranges** — handles Instagram's same-line format (`18-24 30.2%`) and TikTok's split-line format (`18 - 24` then `7.8%` on the next line).
- **Gender split** — Instagram uses Men/Women; TikTok uses Male/Female. Missing gender is inferred from the other (`100 - known`).
- **Audience + content breakdowns** — scoped to the correct page section to avoid false matches.
- **Multi-image merge** — `mergeStats()` accumulates results across all screenshots, taking the first non-zero / non-null value per field.

---

## Database Schema

### `profiles`

| Column | Type | Description |
|---|---|---|
| `id` | UUID | FK → `auth.users`, cascade delete |
| `username` | TEXT | Unique, URL-safe slug |
| `name` | TEXT | Display name |
| `bio` | TEXT | Optional, max 160 chars |
| `niches` | TEXT[] | e.g. `{Fashion, Fitness, Tech}` |
| `instagram_handle` | TEXT | Without `@` |
| `tiktok_handle` | TEXT | Without `@` |
| `contact_email` | TEXT | Powers "Work With Me" email button |
| `whatsapp_number` | TEXT | Powers WhatsApp button (E.164 format) |
| `followers` | INTEGER | Legacy field |
| `avg_likes` | INTEGER | Legacy field |
| `avg_comments` | INTEGER | Legacy field |
| `avg_views` | INTEGER | Legacy field |
| `media_kit_data` | JSONB | Full `MediaKitStats` object from OCR |
| `setup_completed` | BOOLEAN | True after first `/setup` submission |
| `created_at` | TIMESTAMPTZ | Auto |
| `updated_at` | TIMESTAMPTZ | Auto (trigger) |

### `screenshots`

| Column | Type | Description |
|---|---|---|
| `id` | UUID | PK |
| `profile_id` | UUID | FK → `profiles` |
| `platform` | TEXT | `instagram` / `tiktok` / `other` |
| `storage_path` | TEXT | Path inside the `screenshots` bucket |
| `public_url` | TEXT | Public URL |
| `ocr_raw` | JSONB | Raw Vision API response |
| `ocr_stats` | JSONB | Parsed stats for this screenshot |
| `is_active` | BOOLEAN | Whether shown on the media kit |
| `created_at` | TIMESTAMPTZ | Auto |

### Row Level Security

| Table | Policy |
|---|---|
| `profiles` | Public SELECT; owner-only UPDATE |
| `screenshots` | Public SELECT; owner-only INSERT / UPDATE / DELETE |
| Storage (`screenshots` bucket) | Public read |

---

## API Routes

### `POST /api/upload`

Uploads a screenshot to Supabase Storage.

**Request:** `multipart/form-data` with a `file` field.

**Response:**
```json
{ "path": "user-id/1234567890.jpg", "publicUrl": "https://..." }
```

### `DELETE /api/upload`

Deletes a screenshot from storage. Users can only delete their own files.

**Request:** `application/json`
```json
{ "path": "user-id/1234567890.jpg" }
```

### `POST /api/ocr`

Runs OCR on one or more images and returns parsed analytics stats.

**Request:** `application/json` — three modes:

```json
// Single image (base64)
{ "imageBase64": "..." }

// Single image (URL)
{ "imageUrl": "https://..." }

// Multiple images
{ "images": [{ "base64": "..." }, { "url": "https://..." }] }
```

**Response:**
```json
{
  "stats": { /* MediaKitStats */ },
  "rawTexts": ["extracted text per image..."],
  "warnings": ["Image 2: no text detected — enter stats manually."]
}
```

---

## Available Scripts

```bash
npm run dev      # Start development server (http://localhost:3000)
npm run build    # Production build
npm run start    # Start production server
npm run lint     # ESLint
```

---

## Deployment

Set these environment variables on your hosting provider (e.g. Vercel):

```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
GOOGLE_CLOUD_PROJECT_ID
GOOGLE_CLOUD_CLIENT_EMAIL
GOOGLE_CLOUD_PRIVATE_KEY
NEXT_PUBLIC_APP_URL   ← set to your production domain
```

On Vercel, the `GOOGLE_CLOUD_PRIVATE_KEY` multiline value works correctly when pasted directly into the environment variable field (Vercel handles the newlines).

Update the Google OAuth redirect URI and Supabase Site URL to match your production domain.

---

## Security Notes

- `.env.local` is gitignored and must never be committed.
- `SUPABASE_SERVICE_ROLE_KEY` is only used in server-side API routes — never in client code.
- The `/api/upload` DELETE route validates that the file path starts with the authenticated user's ID before deleting.
- RLS policies on the database ensure users can only modify their own data.
- The `screenshots` Storage bucket is public-read, which is intentional — media kit pages are public and display analytics screenshots.

---

## License

Private — all rights reserved.
