# Migration and branch inventory — 2026-12-04

Step 1 of `2026-12-02-edusitepro-branch-and-migration-sync-plan.md` ("Freeze the baseline"). All data below was read fresh this turn via `git` and the Supabase CLI (`supabase migration list`), which connects read-only to the linked database's migration ledger table. No schema or branch state was changed.

## Linked Supabase project

The local checkout is linked (`supabase/.temp/linked-project.json`) to:

- **ref:** `bppuzibjlxgfwrujzfsz`, name **`edusitepro`** (ap-southeast-1, ACTIVE_HEALTHY)

This is **not** the `EduDash-Pro` project (`lvvvjywrmpcqrpvuptdi`) that earlier browser checks in this thread queried for `emergency_contact_relation`. That's expected, not a bug: `supabase/functions/sync-registration-to-edudash/` exists specifically to copy rows from this site's own `edusitepro` database into `EduDash-Pro`. But it means the emergency-contact column confirmation done earlier only verified `EduDash-Pro`'s copy of `registration_requests` — **the `edusitepro` project's own `registration_requests` schema has not been checked in this thread.** That's a gap worth closing before calling the fix fully verified end-to-end.

## Migration ledger vs local files (linked project `edusitepro`)

- Local files: **33** (`supabase/migrations/*.sql`)
- Remote ledger entries: **34**
- **Matched** (applied, local file = remote ledger entry) — 7: `20251025160000`, `20251025174000`, `20251025185000`, `20251025190000`, `20251025212500`, `20251025213000`, `20251025214500`
- **Remote-only** (ledger entry with no matching local file) — 1: `20251026` (bare version string, not a full timestamp — origin unconfirmed, likely a manual/partial ledger insert; **not verified**)
- **Local-only** (file exists, never applied to this database) — **26**: everything from `20251026102900_organizations.sql` through today's new `20261204120000_add_registration_confirmation_sent_at.sql`

This matches the 2026-12-02 plan's count (32 files / 7 matched / 25 local-only) plus the one new migration added today, now at 26 local-only.

Dead/unused, separate from the live path (`package.json` and `supabase/config.toml` only reference `supabase/migrations/`, never this folder):
- `migrations/add_document_upload_columns.sql`
- `migrations/add_payment_tracking.sql`
- `migrations/add_registration_fields.sql` (still has the old `emergency_contact_relationship` name)

## Branch and ref state

| Ref | Tip SHA | vs `origin/main` (`e97c93c`) |
|---|---|---|
| `fix/emergency-contact-digits` (current, local) | `6e6c13e` | ahead 142 / behind 132 |
| `fix/emergency-contact-digits` (**origin**) | `0d4575b` | — local is 1 unpushed commit ahead of its own remote branch |
| `main` (local) | `84b54a6` | ahead 131 / behind 132 |
| `main` (origin) | `e97c93c` | baseline |
| `delivery/registration-follow-up` | `a05d0c7` | ahead 131 / behind 132 |
| `feat/whatsapp-pop-link` | `a05d0c7` | ahead 131 / behind 132 |
| `tmp/jwt-purge-upload-ca5af5a` | `ca5af5a` | pushed to origin, not compared |

Merge base of `fix/emergency-contact-digits` and `origin/main`: `5e5d4ab`.

Other remote branches not locally tracked: `copilot/fix-forgot-password-issues`, `vercel/react-server-components-cve-vu-ve8rn7`.

Working tree: 11 modified files + 2 untracked (`docs/plans/`, the new migration) — unchanged from before this turn, nothing staged or committed.

## Not verified (carried over, still open)

- Deployment commit actually live in production, and a schema backup/restore path — not read this turn.
- What `20251026` in the ledger corresponds to.
- Whether the 26 local-only migrations are safe to apply in order against the live `edusitepro` schema.
- The `edusitepro` project's own `registration_requests.emergency_contact_*` columns (only `EduDash-Pro`'s copy was checked).
