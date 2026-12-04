-- Duplicate-send guard for POST /api/registrations/send-confirmation.
-- The route claims a send by setting this column (only while it is still null) before
-- calling the email provider, so a repeat call within the confirmation window can't
-- re-send; a failed send clears it back to null so a genuine retry still works.
alter table public.registration_requests
  add column if not exists confirmation_email_sent_at timestamptz;
