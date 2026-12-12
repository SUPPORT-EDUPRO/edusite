-- Forward cleanup for environments where an earlier draft of 20261207100100
-- installed EduSitePro-owned counter triggers/functions. DashPro owns these
-- counters and syncs their values into marketing_campaigns.

DROP TRIGGER IF EXISTS enforce_campaign_capacity_on_registration
  ON public.registration_requests;
DROP TRIGGER IF EXISTS sync_campaign_redemption_counters_from_registration
  ON public.registration_requests;
DROP TRIGGER IF EXISTS sync_campaign_redemption_counters_from_campaign
  ON public.marketing_campaigns;
DROP TRIGGER IF EXISTS enforce_campaign_configuration
  ON public.marketing_campaigns;
DROP TRIGGER IF EXISTS restore_derived_campaign_redemption_counter
  ON public.marketing_campaigns;

DROP FUNCTION IF EXISTS public.recompute_campaign_redemption_counters(uuid);
DROP FUNCTION IF EXISTS public.enforce_campaign_capacity();
DROP FUNCTION IF EXISTS public.sync_campaign_redemption_counters_from_registration();
DROP FUNCTION IF EXISTS public.enforce_campaign_configuration();
DROP FUNCTION IF EXISTS public.restore_derived_campaign_redemption_counter();

-- Retire the legacy direct-increment RPC as well. No EduSitePro code should
-- mutate current_redemptions, confirmed_redemptions, or reserved_redemptions.
DROP FUNCTION IF EXISTS public.increment_campaign_redemptions(uuid);

-- Preserve the older discount API for any external callers, but remove its
-- direct counter write. Capacity now reads the DashPro-synced counters.
CREATE OR REPLACE FUNCTION public.apply_campaign_discount(
  p_registration_id uuid,
  p_campaign_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_campaign record;
  v_fee_amount decimal(10,2);
  v_discount decimal(10,2);
  v_final_amount decimal(10,2);
BEGIN
  SELECT *
    INTO v_campaign
    FROM public.marketing_campaigns
   WHERE id = p_campaign_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Campaign not found');
  END IF;

  IF v_campaign.active = false
     OR now() < v_campaign.start_date
     OR now() > v_campaign.end_date
     OR (
       v_campaign.max_redemptions IS NOT NULL
       AND coalesce(v_campaign.confirmed_redemptions, 0)
         + coalesce(v_campaign.reserved_redemptions, 0) >= v_campaign.max_redemptions
     ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Campaign is not valid');
  END IF;

  SELECT amount
    INTO v_fee_amount
    FROM public.organization_fee_structures
   WHERE organization_id = v_campaign.organization_id
     AND fee_type = 'registration_fee'
     AND active = true;

  IF v_campaign.discount_type = 'percentage' THEN
    v_discount := v_fee_amount * (v_campaign.discount_value / 100);
    IF v_campaign.max_discount_amount IS NOT NULL
       AND v_discount > v_campaign.max_discount_amount THEN
      v_discount := v_campaign.max_discount_amount;
    END IF;
  ELSIF v_campaign.discount_type = 'fixed_amount' THEN
    v_discount := v_campaign.discount_value;
  ELSIF v_campaign.discount_type = 'waive_registration' THEN
    v_discount := v_fee_amount;
  END IF;

  v_final_amount := v_fee_amount - v_discount;

  UPDATE public.registration_requests
     SET campaign_applied = p_campaign_id,
         registration_fee_amount = v_fee_amount,
         discount_amount = v_discount,
         final_amount = v_final_amount
   WHERE id = p_registration_id;

  INSERT INTO public.campaign_redemptions (
    campaign_id,
    registration_request_id,
    redeemed_by_email,
    discount_applied,
    original_amount,
    final_amount,
    auto_applied
  )
  SELECT p_campaign_id,
         p_registration_id,
         guardian_email,
         v_discount,
         v_fee_amount,
         v_final_amount,
         v_campaign.auto_apply
    FROM public.registration_requests
   WHERE id = p_registration_id;

  RETURN jsonb_build_object(
    'success', true,
    'original_amount', v_fee_amount,
    'discount', v_discount,
    'final_amount', v_final_amount
  );
END;
$$;
