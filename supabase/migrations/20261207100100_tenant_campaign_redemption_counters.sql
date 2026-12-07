-- DashPro is the sole authority for campaign reservation and confirmation
-- counters. EduSitePro stores the synced values for tenant-scoped display and
-- availability checks, but must not derive or increment them from local rows.

ALTER TABLE public.marketing_campaigns
  ADD COLUMN IF NOT EXISTS confirmed_redemptions integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS reserved_redemptions integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pop_reservation_enabled boolean NOT NULL DEFAULT false;

ALTER TABLE public.marketing_campaigns
  DROP CONSTRAINT IF EXISTS marketing_campaigns_confirmed_redemptions_nonnegative,
  DROP CONSTRAINT IF EXISTS marketing_campaigns_reserved_redemptions_nonnegative;

ALTER TABLE public.marketing_campaigns
  ADD CONSTRAINT marketing_campaigns_confirmed_redemptions_nonnegative
    CHECK (confirmed_redemptions >= 0),
  ADD CONSTRAINT marketing_campaigns_reserved_redemptions_nonnegative
    CHECK (reserved_redemptions >= 0);

COMMENT ON COLUMN public.marketing_campaigns.confirmed_redemptions IS
  'Read-only DashPro-synced count of confirmed campaign redemptions.';
COMMENT ON COLUMN public.marketing_campaigns.reserved_redemptions IS
  'Read-only DashPro-synced count of pending campaign reservations.';
COMMENT ON COLUMN public.marketing_campaigns.pop_reservation_enabled IS
  'DashPro-synced campaign setting controlling proof-of-payment reservations.';
