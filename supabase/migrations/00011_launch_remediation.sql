-- ============================================================================
-- Migration: 00011_launch_remediation.sql
-- Description:
--   1. Persist event hero_card_config JSONB for design team customization.
--   2. Add registration_id to certificates with partial unique index so
--      allowSharedEmail attendees can each receive an issued certificate.
--   3. Provide idempotent atomic cancel_registration_atomic RPC that cleanly
--      branches on UUID vs public REG-... ID, enforces optional eventId scope,
--      cancels associated tickets, and decrements events.registered_count.
-- ============================================================================

-- 1. Persist hero_card_config on events
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS hero_card_config jsonb;

-- 2. Certificate deduplication by registration_id (supports allowSharedEmail)
ALTER TABLE public.certificates
  ADD COLUMN IF NOT EXISTS registration_id uuid REFERENCES public.registrations(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_certificates_registration_id
  ON public.certificates(registration_id)
  WHERE registration_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_certificates_registration_issued_unique
  ON public.certificates(registration_id)
  WHERE registration_id IS NOT NULL AND status = 'issued';

-- 3. Idempotent atomic registration cancellation RPC
CREATE OR REPLACE FUNCTION public.cancel_registration_atomic(
  p_registration_uuid uuid DEFAULT NULL,
  p_public_registration_id text DEFAULT NULL,
  p_event_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reg public.registrations%ROWTYPE;
  v_now timestamptz := now();
BEGIN
  IF p_registration_uuid IS NULL AND (p_public_registration_id IS NULL OR btrim(p_public_registration_id) = '') THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'INVALID_IDENTIFIER',
      'message', 'A valid registration UUID or public registration ID is required.'
    );
  END IF;

  IF p_registration_uuid IS NOT NULL THEN
    SELECT *
    INTO v_reg
    FROM public.registrations
    WHERE id = p_registration_uuid
      AND (p_event_id IS NULL OR event_id = p_event_id)
    FOR UPDATE;
  ELSE
    SELECT *
    INTO v_reg
    FROM public.registrations
    WHERE registration_id = btrim(p_public_registration_id)
      AND (p_event_id IS NULL OR event_id = p_event_id)
    FOR UPDATE;
  END IF;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'NOT_FOUND',
      'message', 'Registration not found.'
    );
  END IF;

  IF v_reg.status = 'cancelled' THEN
    RETURN jsonb_build_object(
      'success', true,
      'already_cancelled', true,
      'id', v_reg.id,
      'registration_id', v_reg.registration_id,
      'event_id', v_reg.event_id,
      'attendee_name', v_reg.attendee_name,
      'email', v_reg.email,
      'message', 'Registration is already cancelled.'
    );
  END IF;

  UPDATE public.registrations
  SET status = 'cancelled',
      updated_at = v_now
  WHERE id = v_reg.id;

  UPDATE public.tickets
  SET status = 'cancelled',
      updated_at = v_now
  WHERE registration_id = v_reg.id
    AND status <> 'cancelled';

  UPDATE public.events
  SET registered_count = GREATEST(0, COALESCE(registered_count, 0) - 1),
      updated_at = v_now
  WHERE id = v_reg.event_id;

  RETURN jsonb_build_object(
    'success', true,
    'already_cancelled', false,
    'id', v_reg.id,
    'registration_id', v_reg.registration_id,
    'event_id', v_reg.event_id,
    'attendee_name', v_reg.attendee_name,
    'email', v_reg.email,
    'message', 'Registration cancelled successfully.'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_registration_atomic(uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_registration_atomic(uuid, text, uuid) TO authenticated, service_role;
