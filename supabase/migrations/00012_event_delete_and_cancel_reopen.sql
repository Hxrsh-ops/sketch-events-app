-- ============================================================================
-- Migration: 00012_event_delete_and_cancel_reopen.sql
-- Description:
--   1. Allow deleting events that have protected 'sent' outbox records by
--      switching communications_outbox.event_id to nullable ON DELETE SET NULL
--      (preserves sent email audit history without blocking event deletion).
--   2. Update cancel_registration_atomic to automatically reopen
--      events.registration_state from 'full' back to 'open' when a seat frees up.
-- ============================================================================

-- 1. Preserve sent outbox audit records on event deletion (ON DELETE SET NULL)
ALTER TABLE public.communications_outbox
  ALTER COLUMN event_id DROP NOT NULL;

ALTER TABLE public.communications_outbox
  DROP CONSTRAINT IF EXISTS communications_outbox_event_id_fkey;

ALTER TABLE public.communications_outbox
  ADD CONSTRAINT communications_outbox_event_id_fkey
  FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE SET NULL;

-- 2. Auto-reopen 'full' events when a registration is cancelled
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
      registration_state = CASE
        WHEN registration_state = 'full'
             AND GREATEST(0, COALESCE(registered_count, 0) - 1) < capacity
          THEN 'open'::registration_state
        ELSE registration_state
      END,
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

NOTIFY pgrst, 'reload schema';
