-- ============================================================
-- Tha Platform – Influencer Hub
-- Migration: 001_initial_schema
-- ============================================================

-- uuid-ossp is enabled by default in Supabase; included for safety
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";


-- ============================================================
-- TABLES
-- ============================================================

-- profiles
-- One row per auth user. Holds all public media kit data.
CREATE TABLE public.profiles (
  id                UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username          TEXT        UNIQUE NOT NULL,
  name              TEXT        NOT NULL DEFAULT '',
  bio               TEXT,
  niches            TEXT[]      NOT NULL DEFAULT '{}',
  instagram_handle  TEXT,
  tiktok_handle     TEXT,
  contact_email     TEXT,
  whatsapp_number   TEXT,

  -- Stats: written by OCR pipeline, editable by the user
  followers         INTEGER     NOT NULL DEFAULT 0,
  avg_likes         INTEGER     NOT NULL DEFAULT 0,
  avg_comments      INTEGER     NOT NULL DEFAULT 0,
  avg_views         INTEGER     NOT NULL DEFAULT 0,

  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE  public.profiles IS 'Public influencer profile / media kit';
COMMENT ON COLUMN public.profiles.niches IS 'e.g. {fashion, fitness, tech}';
COMMENT ON COLUMN public.profiles.followers IS 'Confirmed follower count (from OCR or manual edit)';


-- screenshots
-- One or more analytics screenshots per influencer.
-- Only the row where is_active = true is shown on the media kit.
CREATE TABLE public.screenshots (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id    UUID        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  platform      TEXT        NOT NULL CHECK (platform IN ('instagram', 'tiktok', 'other')),
  storage_path  TEXT        NOT NULL,   -- path inside the 'screenshots' Supabase Storage bucket
  public_url    TEXT,                   -- signed/public URL set after upload

  -- OCR outputs
  ocr_raw       JSONB,                  -- full Vision API text annotation (for debugging)
  ocr_stats     JSONB,                  -- parsed result: {followers, likes, comments, views}

  is_active     BOOLEAN     NOT NULL DEFAULT TRUE,  -- the screenshot shown on the media kit

  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON COLUMN public.screenshots.ocr_raw   IS 'Raw textAnnotations array from Vision API';
COMMENT ON COLUMN public.screenshots.ocr_stats IS 'Parsed numbers: {followers, likes, comments, views}';


-- ============================================================
-- INDEXES
-- ============================================================

-- Username is used on every public page load (/[username])
CREATE INDEX idx_profiles_username ON public.profiles(username);

-- Joining screenshots to a profile is the most common query
CREATE INDEX idx_screenshots_profile_id ON public.screenshots(profile_id);

-- Quickly find the active screenshot for a profile
CREATE INDEX idx_screenshots_active ON public.screenshots(profile_id, is_active);


-- ============================================================
-- TRIGGER: keep updated_at current on profiles
-- ============================================================

CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();


-- ============================================================
-- TRIGGER: auto-create a profile row when a user signs up
--
-- Runs as SECURITY DEFINER so it can write to public.profiles
-- even before the user's RLS policies are in effect.
-- ============================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  base_username TEXT;
  final_username TEXT;
BEGIN
  -- Derive a username from the email prefix, lowercase, strip dots
  base_username := LOWER(REGEXP_REPLACE(SPLIT_PART(NEW.email, '@', 1), '[^a-z0-9_]', '', 'g'));

  -- Append a short random suffix to avoid collisions
  final_username := base_username || '_' || SUBSTR(REPLACE(gen_random_uuid()::TEXT, '-', ''), 1, 6);

  INSERT INTO public.profiles (id, username, name, contact_email)
  VALUES (
    NEW.id,
    final_username,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    NEW.email
  );

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();


-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

ALTER TABLE public.profiles    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.screenshots ENABLE ROW LEVEL SECURITY;


-- profiles ──────────────────────────────────────────────────

-- Anyone (including anonymous visitors) can view any profile.
-- This is required for the public /[username] media kit page.
CREATE POLICY "profiles: public read"
  ON public.profiles
  FOR SELECT
  USING (TRUE);

-- Only the owner can update their own profile.
CREATE POLICY "profiles: owner update"
  ON public.profiles
  FOR UPDATE
  USING (auth.uid() = id);


-- screenshots ───────────────────────────────────────────────

-- Public read so screenshots show on the media kit page.
CREATE POLICY "screenshots: public read"
  ON public.screenshots
  FOR SELECT
  USING (TRUE);

-- Insert: the authenticated user must own the linked profile.
CREATE POLICY "screenshots: owner insert"
  ON public.screenshots
  FOR INSERT
  WITH CHECK (
    auth.uid() = (SELECT id FROM public.profiles WHERE id = profile_id LIMIT 1)
  );

-- Update: same ownership check.
CREATE POLICY "screenshots: owner update"
  ON public.screenshots
  FOR UPDATE
  USING (
    auth.uid() = (SELECT id FROM public.profiles WHERE id = profile_id LIMIT 1)
  );

-- Delete: same ownership check.
CREATE POLICY "screenshots: owner delete"
  ON public.screenshots
  FOR DELETE
  USING (
    auth.uid() = (SELECT id FROM public.profiles WHERE id = profile_id LIMIT 1)
  );


-- ============================================================
-- STORAGE BUCKET
-- NOTE: buckets cannot be created via SQL.
-- Go to Supabase Dashboard → Storage → New bucket:
--   Name:   screenshots
--   Public: true   (so public_url links work without signing)
-- ============================================================
