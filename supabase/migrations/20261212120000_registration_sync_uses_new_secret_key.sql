-- Registration sync: stop sending the legacy service role key.
--
-- Older versions of notify_registration_submission() had the legacy service_role key written
-- into the function and sent it as `Authorization: Bearer`. The new secret keys are not JWTs,
-- so Supabase expects them on the `apikey` header instead, and they must not be written into SQL.
--
-- Both trigger functions that call sync-registration-to-edudash now read a secret key from Vault
-- at call time and send it on `apikey`. Before applying this migration, add the secret in
-- Vault (Database > Vault) under the name `registration_sync_secret_key`, holding one of this
-- project's new secret keys. Until that secret exists the call goes out without a key and the
-- function answers 401, with a warning in the database log.
--
-- The request bodies are unchanged. Which trigger is attached is unchanged.

CREATE OR REPLACE FUNCTION public.registration_sync_headers()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault
AS $$
DECLARE
  v_key text;
BEGIN
  SELECT decrypted_secret INTO v_key
  FROM vault.decrypted_secrets
  WHERE name = 'registration_sync_secret_key'
  LIMIT 1;

  IF v_key IS NULL OR v_key = '' THEN
    RAISE WARNING 'Vault secret registration_sync_secret_key is not set; registration sync will be refused';
    RETURN jsonb_build_object('Content-Type', 'application/json');
  END IF;

  RETURN jsonb_build_object('Content-Type', 'application/json', 'apikey', v_key);
END;
$$;

REVOKE ALL ON FUNCTION public.registration_sync_headers() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.notify_registration_submission()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM net.http_post(
    url := 'https://bppuzibjlxgfwrujzfsz.supabase.co/functions/v1/sync-registration-to-edudash',
    headers := public.registration_sync_headers(),
    body := jsonb_build_object(
      'record', row_to_json(NEW),
      'type', 'new_registration'
    )
  );
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Failed to call webhook: %', SQLERRM;
    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.notify_registration_submission() IS 'Triggers Edge Function to sync registration to EduDashPro';

CREATE OR REPLACE FUNCTION public.trigger_sync_registration_to_edudash()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM net.http_post(
    url := 'https://bppuzibjlxgfwrujzfsz.supabase.co/functions/v1/sync-registration-to-edudash',
    headers := public.registration_sync_headers(),
    body := jsonb_build_object('record', to_jsonb(NEW))
  );
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.trigger_sync_registration_to_edudash() IS 'Automatically syncs new registrations from EduSite to EduDash for admin review';
