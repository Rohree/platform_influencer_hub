-- ============================================================
-- Migration: 002_add_media_kit_data
-- Adds a JSONB column to profiles for the rich, merged analytics
-- data accumulated from all uploaded screenshots.
-- ============================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS media_kit_data JSONB,
  ADD COLUMN IF NOT EXISTS setup_completed BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN public.profiles.setup_completed IS
  'True once the user has submitted the /setup form at least once.';

COMMENT ON COLUMN public.profiles.media_kit_data IS
  'Merged MediaKitStats JSON from all OCR screenshots. '
  'Structure: { platform, followersTotal, ageRanges, genderMalePct, genderFemalePct, '
  'totalViews, profileViews, accountsReached, viewsByAudience, viewsByContent, '
  'totalInteractions, likes, comments, shares, saves, reposts, '
  'interactionsByAudience, interactionsByContent, '
  'profileActivityTotal, profileVisits, externalLinkTaps, '
  'totalViewers, newViewers }';
