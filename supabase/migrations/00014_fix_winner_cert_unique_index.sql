-- ============================================================================
-- Migration: 00014_fix_winner_cert_unique_index.sql
-- Description:
--   Migration 00011 created idx_certificates_registration_issued_unique on
--   (registration_id) alone, which prevented a checked-in winner who already
--   received a participation certificate from also receiving a winner/merit
--   certificate (as intended by Migration 00013).
--   This updates the partial unique index to scope by (registration_id, certificate_type).
-- ============================================================================

DROP INDEX IF EXISTS public.idx_certificates_registration_issued_unique;

CREATE UNIQUE INDEX IF NOT EXISTS idx_certificates_registration_issued_unique
  ON public.certificates (registration_id, certificate_type)
  WHERE registration_id IS NOT NULL AND status = 'issued';

NOTIFY pgrst, 'reload schema';
