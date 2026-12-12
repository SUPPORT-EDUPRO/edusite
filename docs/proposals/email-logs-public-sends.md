# Proposal: log public registration emails

Status: draft only. This proposal has not been applied to Supabase.

## Problem

The public registration confirmation route has no signed-in user. The shared
`public.email_logs` table currently requires `user_id`, so a successful public
confirmation cannot be recorded without inventing or borrowing an identity.
EduSitePro therefore sends the email first and records only a privacy-safe
console receipt containing the registration id, email kind, status and Resend
message id.

Staff-triggered resend and approval emails are unaffected: they use the
authenticated staff member's id and the registration's `organization_id`.

## Proposed schema change (DashPro-owned migration)

Make `public.email_logs.user_id` nullable. Keep `organization_id` required and
retain its foreign key to `preschools.id`. Do not add a synthetic user or reuse a
staff account for public sends.

Before applying the migration, confirm that every reader treats `user_id` as
optional and does not use it as the tenant boundary. Tenant access must continue
to be derived from `organization_id` and the requesting user's authorized
organization.

## Required security checks

1. Inspect every RLS policy on `public.email_logs` and confirm that a row with
   `user_id IS NULL` cannot become readable outside its `organization_id`.
2. Inspect every view, RPC, Edge Function and application query that reads
   `email_logs`; update types and null handling where required.
3. Keep browser/client inserts denied. Only the service role should insert a
   public-send row.
4. Add migration tests proving that an authorized staff reader can read their
   own organization's null-user row and cannot read another organization's row.
5. Add an insert test proving the service role can create a row with
   `user_id = NULL`, a valid `organization_id`, an allowed status, and the
   Resend id in `message_id`.

## EduSitePro follow-up after approval and deployment

Once the DashPro migration and generated types are deployed, update
`sendTransactionalEmail` so public confirmation sends insert the same payload as
staff sends with `user_id: null`. Then verify a fictional registration against
the deployed route. The email send must remain independent of logging: a logging
failure must not turn a delivered email into an API failure.
