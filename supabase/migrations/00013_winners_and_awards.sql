-- ============================================================================
-- Migration: 00013_winners_and_awards.sql
-- Description:
--   1. Adds award_tier and award_label columns to registrations and teams
--      for designating 1st/2nd/3rd Place, Special Mention, or Custom awards.
--   2. Adds certificate_type ('participation' | 'winner' | 'merit') and
--      award_title to certificates, allowing participants to hold BOTH a
--      participation certificate and a winner/merit certificate per event.
--   3. Heals any stale events stuck on registration_state = 'full' when
--      registered_count < capacity.
-- ============================================================================

-- 1. Winner / Award columns on registrations and teams
ALTER TABLE public.registrations
  ADD COLUMN IF NOT EXISTS award_tier text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS award_label text DEFAULT NULL;

ALTER TABLE public.teams
  ADD COLUMN IF NOT EXISTS award_tier text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS award_label text DEFAULT NULL;

-- 2. Certificate type & award title on certificates
ALTER TABLE public.certificates
  ADD COLUMN IF NOT EXISTS certificate_type text NOT NULL DEFAULT 'participation',
  ADD COLUMN IF NOT EXISTS award_title text DEFAULT NULL;

-- Allow both a participation certificate and a winner/merit certificate for the same registration
ALTER TABLE public.certificates
  DROP CONSTRAINT IF EXISTS certificates_registration_id_key;

DROP INDEX IF EXISTS idx_certificates_event_email_unique;

CREATE UNIQUE INDEX IF NOT EXISTS idx_certificates_event_email_type_unique
  ON public.certificates (event_id, lower(recipient_email), certificate_type);

-- 3. Heal any stale events stuck in 'full' state when seats are actually available
UPDATE public.events
SET registration_state = 'open'::registration_state,
    updated_at = now()
WHERE registration_state = 'full'
  AND capacity > 0
  AND COALESCE(registered_count, 0) < capacity;

NOTIFY pgrst, 'reload schema';
