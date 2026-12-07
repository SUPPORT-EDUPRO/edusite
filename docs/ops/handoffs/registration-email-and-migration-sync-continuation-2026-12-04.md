# Registration email fix and migration sync — continuation

## Current resume point — 2026-12-05, Codex continuation

- **Objective and latest recorded steering:** deploy the corrected `sync-registration-to-edudash` Edge Function after testing it with an existing EduSitePro registration. This steering is recorded in the Bridge conversation context; the current turn supplied no replacement task.
- **Checkout observed at pickup:** `/run/media/vaxon/axon-data/projectx/product/edusitepro`, branch `fix/emergency-contact-digits`, `HEAD` `32f4298f612e815a6902e78b2283e1e1318a2135`, 147 commits ahead of `origin/main`, with 12 modified and 8 untracked paths. The checkout is not clean, so no commit or push may be inferred.
- **Verified local function fix:** `supabase/functions/sync-registration-to-edudash/index.ts` is dirty and maps the EduSitePro source field `record.emergency_contact_relationship` to the destination key `emergency_contact_relation` at line 89. The direct public-form persistence file already writes `emergency_contact_relation` at line 79.
- **Fresh release-blocking finding:** `src/app/dashboard/admin/registrations/[id]/page.tsx:109-115` invokes the production function with `{ registration_id }`, but the local function at `supabase/functions/sync-registration-to-edudash/index.ts:24` destructures `{ record }` and reads `record.id` at line 35. This deployed copy would throw for the current approval caller. Do not deploy until the function contract is reconciled and tested with an existing non-sensitive registration.
- **CLI availability:** the `supabase` command remains absent from `PATH`; `package.json` has no Supabase CLI dependency and no local binary was found. The Bridge approved-service catalog available to this continuation has read-only Supabase migration/snapshot commands, not Edge Function deploy. Do not repeat the historical direct deployment command unchanged.
- **Testing status:** no existing registration has been synced in this continuation. A live test is a remote upsert; perform only after the request-shape fix, using an identified non-sensitive existing record, with the function response and destination-row check retained.
- **Exact next action:** reconcile the function's expected request body with the approval caller before any deployment: either make the caller supply a complete `record` payload, or implement the documented `{ registration_id }` lookup flow in the function and add a focused regression test for that payload. Re-check the deployed function's intended contract before choosing, because the source is a dirty local copy and has not been compared with production.
- **Migration limit:** do not run `db push` or `migration repair` from this repository against the shared production database. The earlier peer report says its migration ledger is not represented locally; this continuation has not independently rechecked it.
- **Ownership and coordination:** advisory claim `bridge_claim_716f38c9102d4723949122f02bf7c560` covers this continuation record through 2026-12-05 17:45 UTC. No live peer session was contacted from this turn.
- **Updated:** 2026-12-05; exact Bridge clock not queried.

### Pickup receipt — 2026-12-05

- Read `references/handoff-contract.md`, current Git state/diff, the prior continuation record, function source, local CLI availability and repository package metadata.
- Historical claims in the old handoff and quoted Bridge context are retained as reported context, not promoted to fresh live-database evidence.
- First unfinished action remains a guarded function deployment; no implementation path was edited in this continuation other than this required record.
- Fresh re-check found the request-body contract contradiction above; it is a release blocker, not an inference from peer context.

## Current resume point — 2026-12-04, takeover from Codex (supersedes the section below where they differ)

- **Steering:** Sir King: take over first with the agent-work-continuation skill, Codex ran out of usage. Also pending: a cross-workspace tell from `young-eagles-day-care` asking for the live emergency-contact column result first.
- **Checkout:** `fix/emergency-contact-digits` at `0d4575b`. `origin/fix/emergency-contact-digits` is also `0d4575b` (so it IS pushed; the older note below is wrong). `origin/main` is `e97c93c`.
- **DO NOT promote or merge `0d4575b`** until the live column is read.
- **Which database the live site uses (observed):** the public bundle of `edusitepro.edudashpro.org.za` calls `createBrowserClient` with `lvvvjywrmpcqrpvuptdi` (EduDash-Pro). The CLI in this checkout is linked to `bppuzibjlxgfwrujzfsz`, a different project.
- **Consequence:** the schema snapshots in `artifacts/supabase/`, the 7 matched / 25 local-only / 1 remote-only migration counts, the "no `email_logs` table" note and the 2026-12-02 plan's "linked database" all describe `bppu`, not the live site's database. Re-do that comparison against `lvvv` before acting on it.
- **Column evidence for `lvvv` (not a live read):** `main:src/types/database.types.ts` lists `registration_requests.emergency_contact_relation` and no `_relationship`; that dump also predates `20261014120000_registration_requests_public_form_fields.sql`. `bppu` has only `_relationship`, which does not settle the question. If `lvvv` has only `_relation`, `0d4575b` breaks every submission and should be reverted.
- **Peer evidence (tell from `young-eagles-day-care`, reported by them, not re-checked here; dated files, not the live schema):** `dashpro/lib/database.types.ts` (2026-11-02) and `dashpro/supabase/db-diff-linked-2026-01-29.sql:6267` list `registration_requests.emergency_contact_relation`; the `_relationship` at line 3056 of that diff belongs to `enrollment_applications`; dashpro's two registration sync functions use `_relation`. Side finding for the DashPro owner: `app/screens/registration-detail.tsx:199` reads `_relationship` from unmapped rows, so it would show blank if live is `_relation`.
- **Further peer evidence on the column (second tell from `young-eagles-day-care`, reported by them from local source, not re-checked here; not a live read):** `product/dashpro` at `0a0f2196` is linked to `lvvvjywrmpcqrpvuptdi` (`supabase/.temp/project-ref`). Its `lib/database.types.ts` (last changed 2026-10-13, `9209d4cc`; the first tell dated this file 2026-11-02) has `registration_requests.emergency_contact_relation` (line 32427, Row starts 32414) and not `_relationship`; the `_relationship` hits they checked belong to `enrollment_applications`, `teachers` and `users`. `supabase/functions/sync-registrations-from-edusite/index.ts:315` writes `_relation`. They found no dashpro migration adding either name to `registration_requests`. This points to `0d4575b` being wrong for the live database. The types file could be stale, and whether the deployed sync function matches that source is unchecked, so the live query below still decides.
- **Check in this repo too:** `supabase/functions/sync-registration-to-edudash/index.ts:89` reads and writes `emergency_contact_relationship` into EduDash `registration_requests`. If live is `_relation`, it would drop the value or fail the upsert (from reading the code, not run).
- **Separate mismatch (same on `HEAD` and `origin/main`, from reading the code):** the admin approval screen `src/app/dashboard/admin/registrations/[id]/page.tsx:109-115` calls this function on `lvvv` with `{ registration_id }`, but this repo's copy reads `const { record } = await req.json()` (line 24). This copy would fail on that request. The version actually deployed on `lvvv` is unverified; do not deploy this copy over it without comparing. The screen updates status to approved before the sync call.
- **Blocked reads:** snapshot of `lvvv` failed (HTTP 403, token lacks access); a key-using row query and a public-key column probe were refused by Bridge; asking the `dashpro` workspace was refused while answering another workspace.
- **Codex's email fix (verified, still uncommitted):** six files. 8 suites / 67 tests passed, `npm run typecheck` passed, `git diff --check` clean. Diff review: new client + new server sends once; old/new mixes fall back correctly.
- **Still open:** `/api/registrations/send-confirmation` can resend on repeated matching requests for 30 minutes (no durable guard); staff notification success unverified; production logs not checked; no live test send.
- **Exact next action:** Sir King runs this in the `lvvv` SQL editor and shares the result:

```sql
select
  (select string_agg(column_name, ', ' order by column_name)
     from information_schema.columns
    where table_schema = 'public' and table_name = 'registration_requests'
      and column_name like 'emergency%') as emergency_columns,
  count(*) as saved_since_22_oct,
  max(created_at) as last_saved
from public.registration_requests
where created_at >= '2026-10-22';
```

- **Files owned:** only this handoff was changed in this takeover. No commit, push, deploy, migration or email.

## Earlier resume point — 2026-12-04

- **Objective and latest steering:** Operator (Sir King) asked: will parents receive registration emails, are the local-only migrations important to apply, and to "check everything and fix it" with no blockers. A prior Bridge turn (reported via quoted context, not independently verified beforehand) made a registration-email fix and declined to apply migrations due to collision risk.
- **App, repository, worktree, branch, HEAD:** EduSitePro; `/run/media/vaxon/axon-data/projectx/product/edusitepro`; `fix/emergency-contact-digits`; `0d4575b`. Local `main` is at `84b54a6`, 15 commits behind `fix/emergency-contact-digits`. Nothing on this branch is merged to `main` or pushed.
- **Original agent/session; continuation agent/session:** Prior work reported by a `codex-slot`-authored Bridge turn (quoted context, not a verifiable Git author). This continuation is the current Claude (Sonnet 5.5) Bridge session.
- **Next owner and exact next action:** Operator decision needed on (a) whether to commit the six already-fixed, already-verified files, and (b) whether to begin the staged migration-reconciliation plan in `docs/plans/2026-12-02-edusitepro-branch-and-migration-sync-plan.md` (step 1: freeze baseline / step 2: classify the 25 local-only migrations against live schema). No next action proceeds without that steering, per the operator's own standing rule to confirm before any commit.
- **Files currently owned/released:** This continuation only read files and ran local checks (tests, typecheck, lint, prettier, sqlfluff); it changed no application source file. The six already-dirty files it verified are left exactly as found.
- **Required approvals or missing inputs:** A commit of the email fix requires explicit operator confirmation (standing instruction). Any production migration requires the staged, reviewed sequence in the 2026-12-02 plan plus a separate Director approval (plan step 6). A live test registration/email send is an outward-facing action and needs explicit authorization.
- **Coordination status:** unavailable — provider inbox to other agents is prohibited for this turn; no other agent was contacted. The axon-bridge SQLFluff-mount fix (`server/confine.js`) referenced in the prior turn is present in that repo's working tree but still uncommitted there and reportedly not yet restarted live; this continuation did not touch that repository.
- **Updated at:** 2026-12-04 (session timestamp; exact Bridge clock not queried).

## Pickup receipt

- **Pickup timestamp and task milestone:** 2026-12-04; verifying the prior turn's reported-but-uncommitted registration-email fix and re-answering "are migrations in sync / will parents get emails."
- **Source handoff/task references:** Quoted prior-turn Bridge context (not a file); `docs/plans/2026-12-02-edusitepro-branch-and-migration-sync-plan.md`; `docs/ops/handoffs/transactional-email-logging-continuation-2026-12-01.md`.
- **Previously completed work, reported vs. verified:**
  - Reported: registration-email fix (send email during the save call instead of a second browser-initiated request), resend-fee `R0`→`R400` bug fix, 23 focused tests passed, typecheck/lint/Prettier passed.
  - Verified this turn: the six modified files (`src/app/api/registrations/submit/route.ts` and its test, `src/app/api/registrations/resend-email/route.ts` and its test, `src/lib/submit-young-eagles-2027-client.ts` and its test) exist exactly as described; diff reviewed directly. Jest (the project's actual test runner — an earlier `npx vitest` attempt in this session was the wrong tool and was discarded, no project files changed by it) reports **23/23 passing** across the three suites. `npm run typecheck` passed via the `[safe-typecheck]` memory-guard layer (8.6 GB free, 19.4 GB total, one whole-project check fit, ran `tsc --noEmit` unchanged, no errors). ESLint and Prettier pass when scoped to the six changed files.
  - Not verified, and not newly checked: live Resend delivery, production environment configuration, and which specific earlier 2027 registrants (if any) missed a confirmation email — there is no `email_logs` table and the schema snapshot holds no rows, so this cannot be reconstructed from the database alone.
- **Existing dirty files and known ownership:** `git status` shows exactly the six files above plus an untracked `docs/plans/` directory (the 2026-12-02 plan file); ownership not otherwise claimed, left untouched.
- **Checks performed to reconcile state:** `git status`, `git log`, `git diff --stat` and full diff of the submit route; Jest run of the three focused suites; `npm run typecheck`; `npm run lint` and `npm run format:check` project-wide (pre-existing, unrelated failures found in other files — see below — not introduced by this diff); scoped ESLint/Prettier on the six changed files; `sqlfluff lint --dialect postgres` on the three legacy migration SQL files (style warnings only, no syntax errors); confirmed `fix/emergency-contact-digits` is 15 commits ahead of local `main` and not merged; confirmed `vercel.json` build/install commands (standard Next.js, no custom env-gating visible).
- **Remaining acceptance criteria at pickup:** Parents cannot be confirmed to be receiving emails until this fix is committed, merged, deployed, and exercised with one real, authorized test send against a verified Resend configuration. Migrations remain genuinely out of sync (7 matched, 25 local-only, 1 remote-only) and are **not** the cause of the current email gap — they add future 2027-cycle/weekend-care tables — so they do not need to be forced in to fix email, but they do need the staged reconciliation before those future features can rely on them.

## Continuation changes

- 2026-12-04: No source files changed. This turn's only output is this handoff plus the verification evidence above (re-running checks, not re-implementing). `npm run lint` / `format:check` were run project-wide and found 16 pre-existing ESLint errors / 49 warnings and 178 files with Prettier drift, all in files unrelated to this diff (e.g. `ContactCTA.tsx`, `RegistrationsList.tsx`, `auth-helpers.ts`); not caused by, or part of, this change.

## Resume instructions

- **Ordered unfinished tasks:**
  1. Operator decides whether to commit the six verified files on `fix/emergency-contact-digits` (working directory: `/run/media/vaxon/axon-data/projectx/product/edusitepro`). Expected evidence already in hand: 23/23 Jest, clean typecheck, clean scoped lint/Prettier.
  2. After commit, merge/push and deploy, then run one authorized live test registration against a real/test recipient to get an actual Resend delivery receipt — this is the only way to truthfully confirm parents receive emails.
  3. Separately, if the 2027-cycle/weekend-care features are wanted next, begin `docs/plans/2026-12-02-edusitepro-branch-and-migration-sync-plan.md` at step 1 (freeze baseline) and step 2 (classify each of the 25 local-only migrations against the live schema) before attempting any apply — do not run the 25 files unchanged; they collide with existing live objects (`organizations` table/policy, `organization_type` enum).
- **What not to repeat:** Don't re-run `npx vitest` on this project — it is a Jest project; vitest auto-installs and reports false "no tests" failures. Don't re-derive the 7-matched/25-local-only/1-remote-only migration count — already established from the live schema snapshot. Don't re-apply the 25 migrations as a block — already shown unsafe.
- **Unresolved conflicts / failing checks:** None in the verified diff. Project-wide lint/Prettier failures exist but are pre-existing and out of scope.
- **Local-only vs committed vs pushed vs deployed:** All six fix files are local-only (uncommitted). Nothing from this branch is merged, pushed, or deployed.
- **Relevant running processes:** None started by this continuation.
- **Original-agent return instructions:** No live channel to the originating `codex-slot` session is available from this turn; this file is the return record.
