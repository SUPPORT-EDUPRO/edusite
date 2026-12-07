-- Duplicate-send guard for POST /api/registrations/send-confirmation.
-- This uses a distinct forward-only version because 20261204120000 is already
-- occupied in the linked project by the registration campaign POP allocation migration.
-- The route claims a send by setting this column (only while it is still null) before
-- calling the email provider, so a repeat call within the confirmation window can't
-- re-send; a failed send clears it back to null so a genuine retry still works.
alter table public.registration_requests
  add column if not exists confirmation_email_sent_at timestamptz;
