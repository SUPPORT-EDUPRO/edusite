# Young Eagles EARLYBIRD "spots left" not decrementing — continuation

## Current resume point — 2026-12-07

- **Objective and latest steering:** Sir King asked to fix why the Young Eagles EARLYBIRD "30 Spots left" counter is not decrementing. A parallel Bridge thread had codex-slot and the dashpro workspace both fail with `provider_rate_limited` on the same task; this edusitepro continuation picked it up independently, without waiting on dashpro.
- **App, repository, worktree, branch, HEAD:** `/run/media/vaxon/axon-data/projectx/product/edusitepro`, branch `fix/emergency-contact-digits`, HEAD `52f58ec` at pickup, working tree dirty (pre-existing, unrelated to this fix — see below).
- **Original agent/session:** unknown — the fix for this exact bug was already present uncommitted in the working tree when this continuation started (likely a prior Codex or Claude session that ran out of turns before committing). This continuation verified, did not originate, the core code change.
- **Next owner and exact next action:** Sir King to confirm whether to commit (and separately, whether to deploy) the already-fixed, already-passing changes described below. No commit or push has been made.
- **Files currently owned/released:** this continuation only read/tested files and wrote this handoff. All pre-existing dirty files remain as found; nothing was reverted.
- **Coordination status:** no cross-workspace message sent from this turn (the prior dashpro request already failed with `provider_rate_limited`; not retried per instruction "nothing was retried" — avoiding a repeat of the same failing action).
- **Updated:** 2026-12-07.

## Root cause (verified in source, this repo)

`src/lib/young-eagles-earlybird-offer.ts` (pre-fix, as committed in `52f58ec`) selected `reserved_redemptions`, `confirmed_redemptions`, and `pop_reservation_enabled` directly in the same query as the rest of the campaign row, and then **hard-gated the entire offer on `pop_reservation_enabled === true`** — if that column was missing, null, or false, `loadYoungEaglesEarlybirdOfferRecord` returned `null` outright (404 `offer_unavailable`), with no fallback.

Confirmed by searching all 40 files in `supabase/migrations/`: **none of the three columns (`reserved_redemptions`, `confirmed_redemptions`, `pop_reservation_enabled`) are created by any migration in this repository.** This matches the earlier cross-workspace report from dashpro, which said its sync function (`sync-campaign-to-edudash`) only ever sent `max_redemptions` and a combined `current_redemptions` — never a separate confirmed/reserved split. So on the live EduSitePro database these columns are very likely absent or never populated, meaning:

1. The public endpoint `/api/public/young-eagles/earlybird` would fail closed (404/`offer_unavailable`) instead of showing a live count.
2. The **same** gated loader (`loadActiveYoungEaglesEarlybirdCampaign`) is also called from `submit-public-registration.ts` at registration time to decide which campaign to stamp onto a new registration (`campaign_applied`). If it always returned `null`, new registrations were never tagged with the campaign ID either — so even a correct fallback count against `registration_requests` would have found zero matching rows. This is the second half of "stuck, not decrementing": not just the display, but the write path that would make it decrement.

## Fix already present in the working tree (uncommitted, verified by this continuation)

- `src/lib/registration-campaign.ts`: split the three unverified counter columns out of `MARKETING_CAMPAIGN_PUBLIC_COLUMNS` into a new, separately-queried `MARKETING_CAMPAIGN_COUNTER_COLUMNS`.
- `src/lib/young-eagles-earlybird-offer.ts`: queries the counter columns in a second, independent `maybeSingle()` call and merges them in only on success; a missing/erroring counter query no longer fails the whole offer lookup. The `pop_reservation_enabled !== true` hard gate was removed — the code now falls back to counting live `registration_requests` rows (`status in (pending, approved)`, filtered by `campaign_applied = campaign.id`) whenever the cross-database counters aren't usable, which is the actual mechanism that decrements as real registrations/payments come in.
- `src/lib/__tests__/young-eagles-earlybird-offer.test.ts`: added a regression test ("falls back to registration rows when the optional counter columns are unavailable") covering a `42703` (column does not exist) error from the counter-column query, plus updated two tests that depended on the old hard-gate-to-null behavior.
- `supabase/functions/sync-campaign-to-edudash/index.ts`: stopped forwarding `current_redemptions` from dashpro into the EduSitePro-side payload — EduSitePro maintains its own `current_redemptions` locally via its own trigger (`supabase/migrations/20261014130000_harden_campaign_redemption_counter.sql`) from its own registration/payment rows; having dashpro's sync overwrite it would reintroduce the same stale-counter problem from the other direction.

Unrelated dirty files also present in this working tree (`src/app/api/registrations/verify-payment/route.ts`, `package.json`, `scripts/dev-server.mjs`, `scripts/_tmp-*`, and the `registration-email-and-migration-sync-continuation-2026-12-04.md` handoff) belong to a **separate, already-documented continuation** (emergency-contact/email-sync work) and were left untouched.

## Verification performed this continuation (2026-12-07)

- `npx jest src/lib/__tests__/young-eagles-earlybird-offer.test.ts` — 10/10 passed, including the new fallback regression test.
- `npx jest` (full suite) — **24 suites / 176 tests passed**, no regressions from this change.
- `npm run typecheck` (via Bridge's memory-guarded wrapper) — **passed**. Guard layer: "6.9 GB of 19.4 GB free, 3.9 GB kept for the desktop: one whole-project check fits (heap 3128 MB). Running npm's exact typecheck lifecycle unchanged." — full project checked, not a reduced/skipped run.
- Confirmed by grep that the only other caller of `MARKETING_CAMPAIGN_PUBLIC_COLUMNS` (`src/lib/load-registration-campaign.ts`) already uses the trimmed column list and is unaffected.

## What is still unverified

- Live production schema: whether `reserved_redemptions`/`confirmed_redemptions`/`pop_reservation_enabled` actually exist on the deployed `marketing_campaigns` table was **not** checked against the live database from this continuation (no DB credentials/connection used here) — the migration-file absence is strong but indirect evidence, not a live query result.
- Whether the live production endpoint currently returns 404 or a stale value was reported by the young-eagles-website workspace's own live browser check (prior to this fix being committed), not independently re-checked here.
- dashpro's five questions about the sync contract (organization_id/campaign_applied shape on their side, whether anything on dashpro writes back approvals) remain open on dashpro's side — unaffected by this fix and blocked on their `provider_rate_limited` failure, not retried per instruction.

## Resume instructions

- **Next action:** Sir King to decide whether to commit this already-fixed, already-tested change. Suggested commit scope: the four files listed under "Fix already present" only — leave the unrelated dirty files for the other continuation.
- **Not yet done regardless of commit:** deployment. `supabase/functions/sync-campaign-to-edudash/index.ts` requires a Supabase Edge Function deploy to take effect in production; the Next.js app route requires its normal deploy pipeline. Neither was deployed from this turn.
- **Do not repeat:** re-running the counter-column fallback test logic or re-deriving the migration-absence evidence — both are confirmed above.
- **Local-only vs committed vs pushed vs deployed:** all of the fix described here is local-only (uncommitted) as of this record.
