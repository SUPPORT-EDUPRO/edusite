-- SUPERSEDED (2026-12-04). DO NOT APPLY AND DO NOT HAND OVER.
-- The Director chose the proof-of-payment (POP) rule, which this SQL does not implement:
--   approved = confirmed; pending with POP or verified payment = reserved;
--   pending without POP = no spot; rejected = released.
-- DashPro reports it has built that rule in its own repository, not yet applied:
--   supabase/migrations/20261204120000_registration_campaign_pop_spots.sql
-- Kept for history only. The notes below describe the old proposal.
--
-- PROPOSAL ONLY (2026-12-04). Not a migration: nothing applies this file.
-- Owner of the change: DashPro (it owns the shared marketing_campaigns / registration_requests).
--
-- Problem: current_redemptions is a +1 counter that only one approval route calls. Approvals made
-- elsewhere never count, and a rejection or deletion never gives a spot back.
-- Fix: the number is always recounted from the registration rows, so it cannot double count.
--
-- DIRECTOR DECISION: which statuses use up a spot. Edit the one list in campaign_redemption_count.
--   'approved'              = what the code counts today
--   'pending', 'approved'   = a spot is held as soon as the discounted application is saved
--
-- Applying this does not backfill. The first insert, status change or delete on a campaign's
-- registrations recounts that campaign from ALL its rows (test rows included).

CREATE OR REPLACE FUNCTION public.campaign_redemption_count(p_campaign_id uuid)
RETURNS integer
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT count(*)::integer
  FROM public.registration_requests
  WHERE campaign_applied = p_campaign_id
    AND status IN ('approved');
$function$;

CREATE OR REPLACE FUNCTION public.recount_campaign_redemptions(p_campaign_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  -- Lock first: two changes at the same moment recount one after the other.
  PERFORM 1 FROM public.marketing_campaigns WHERE id = p_campaign_id FOR UPDATE;
  UPDATE public.marketing_campaigns
  SET current_redemptions = public.campaign_redemption_count(p_campaign_id)
  WHERE id = p_campaign_id;
END;
$function$;

-- Same name and signature, so existing callers keep working and can no longer add a second +1.
CREATE OR REPLACE FUNCTION public.increment_campaign_redemptions(campaign_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT public.recount_campaign_redemptions(campaign_id);
$function$;

CREATE OR REPLACE FUNCTION public.recount_campaign_on_registration_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  IF TG_OP <> 'INSERT' THEN
    IF OLD.campaign_applied IS NOT NULL THEN
      PERFORM public.recount_campaign_redemptions(OLD.campaign_applied);
    END IF;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    IF NEW.campaign_applied IS NOT NULL THEN
      PERFORM public.recount_campaign_redemptions(NEW.campaign_applied);
    END IF;
  END IF;
  RETURN NULL;
END;
$function$;

DROP TRIGGER IF EXISTS recount_campaign_redemptions_on_registration ON public.registration_requests;
CREATE TRIGGER recount_campaign_redemptions_on_registration
AFTER INSERT OR DELETE OR UPDATE OF status, campaign_applied ON public.registration_requests
FOR EACH ROW EXECUTE FUNCTION public.recount_campaign_on_registration_change();

-- A sync or a manual edit that writes current_redemptions gets the counted figure instead.
CREATE OR REPLACE FUNCTION public.keep_campaign_redemptions_counted()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  NEW.current_redemptions := public.campaign_redemption_count(NEW.id);
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS keep_campaign_redemptions_counted ON public.marketing_campaigns;
CREATE TRIGGER keep_campaign_redemptions_counted
BEFORE UPDATE OF current_redemptions ON public.marketing_campaigns
FOR EACH ROW EXECUTE FUNCTION public.keep_campaign_redemptions_counted();

REVOKE ALL ON FUNCTION public.campaign_redemption_count(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.recount_campaign_redemptions(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.increment_campaign_redemptions(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_campaign_redemptions(uuid) TO service_role;
