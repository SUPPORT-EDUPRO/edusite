# EduSitePro branch and migration reconciliation plan

## Goal

Get the branches in sync and working while many Supabase migrations appear only locally. Success means a tested release commit on `main`, a verified linked database schema and migration ledger, and a recorded disposition for every delivery branch.

## Evidence read (2026-12-02)

- `git status`, `git branch -vv`, `git ls-remote`, `git log --left-right` and `git diff --name-status`: the working tree is clean at `fix/emergency-contact-digits` `0bdb49d`; live `origin/fix/emergency-contact-digits` is also `0bdb49d`, live `origin/main` is `e97c93c`, and local `main` is `84b54a6`. The fix and remote main histories diverge; the fix contains email, security and migration cleanup commits.
- A count of `supabase/migrations/*.sql` found 32 files. Bridge's linked `supabase.migration_list` receipt (`svc_160d1612-8f92-4c5b-b691-3bb955db0cbd`) shows 7 matching versions, 25 local-only versions, and one remote-only version, `20251026`. Migration execution and live schema behavior were not tested.
- Migration application is enabled in `supabase/config.toml:51-53`. The typecheck and test scripts are at `package.json:13-14`. A prior handoff says this divergent checkout needs deliberate reconciliation at `docs/ops/handoffs/young-eagles-public-site-registration-continuation.md:68-70`.

No screen changes.

## Steps and checks

1. **Freeze the baseline.** Record fresh live remote SHAs, all local and remote branch tips, merge bases, working tree status, deployment commit, linked Supabase project reference, migration list, and a schema backup/restore path. Assign one integration owner. **Check:** a dated inventory identifies each ref and the exact project/environment; the original checkout and other workers' changes remain untouched.
2. **Classify the 25 local-only migrations and the remote-only `20251026` ledger entry.** Compare each SQL file with the live schema and the migration's dependencies, including RLS, functions, triggers and data backfills. Establish whether `20251026` corresponds to an old script, an already applied schema change, or a ledger-only record. **Check:** a reviewed matrix records, for every version, expected objects, actual live objects, order, data risk, and action: apply, replace with a new corrective migration, or reconcile history. Do not mark a migration applied merely because its objects seem present.
3. **Prepare and test a database sequence.** Use an isolated database or staging project with a representative schema and safe data. Validate each proposed migration in order, run the SQL lint/checks available in this repo, and exercise positive and negative cases for registration access and the affected functions. Draft a recovery path for each data-changing operation. **Check:** repeatable migration run, schema comparison, contract checks and a reviewed push preview show no unexplained operations. If a historical migration has already run, keep its contents immutable and add a corrective migration where needed.
4. **Integrate code from live `origin/main`.** Create a clean integration branch or worktree at the freshly rechecked remote `main` SHA. Compare the fix branch by patch and behavior; bring across only the missing registration, email and security changes and the reviewed migration sequence. Resolve conflicts explicitly. Do not merge the whole rewritten branch solely to make histories look aligned. **Check:** reviewed file diff and commit list contain only intended changes; `git diff --check`, focused registration/email tests, `npm run typecheck`, and the build pass. Confirm the emergency contact digit behavior remains present.
5. **Stage and verify the combined release.** Apply the reconciled migration sequence to the authorized staging environment, deploy the exact integration commit there, then test the Young Eagles public CTA through final review with fictional data. Run a separate, authorized end-to-end submission test with a dedicated test recipient and verify the database row, send status and provider receipt without duplicating a real family's application. **Check:** migration list and live schema match the reviewed matrix; browser and email receipts tie to the exact commit and environment.
6. **Promote in order.** After the Director reviews the exact commit, database operation and release target, apply the approved production migrations with a backup/recovery window, verify the live schema and migration list, then land and deploy the tested code to `main`. If compatibility requires code before schema, document that specific order before the operation. **Check:** live remote `main`, deployed commit, schema, and registration/email smoke checks agree; halt if any gate fails.
7. **Align branch references and finish real-world checks.** Compare `fix/emergency-contact-digits`, `delivery/registration-follow-up`, `feat/whatsapp-pop-link`, local `main`, and temporary JWT-purge branch against the released `main`. Fast-forward, rebase or retire each only after confirming no unique needed work; do not force-update or delete a remote ref without a separate explicit decision. Verify key-rotation status before treating the prior leaked key as resolved. Identify the three intended registrations and prior send states, then send each email once through the approved staff flow only after recipient and action review. **Check:** a branch ledger shows the disposition of every ref, and each actual email has one verified provider receipt or a documented failure.

## What could go wrong

- The linked database may contain objects that are absent from its migration ledger. Applying all 25 files blindly could duplicate objects, overwrite policies, or change live data. The schema matrix and staged run are required before production.
- A branch merge could reintroduce old code or the previously purged secret. Review the resulting tree and secret scan the exact integration commit; preserve the original refs until the release is proven.
- A restart or second worker could act on stale SHAs or resend an email twice. Recheck refs and send state immediately before each guarded action; record receipts with stable identifiers.
- A production migration may be irreversible. Take and verify the appropriate backup/recovery route, stage additive changes first where possible, and stop on unexpected drift.

## Decisions for Sir King

- **Scope of `main`:** Recommended: integrate only missing, reviewed registration/email/security changes. Alternative: merge the entire fix branch, which includes broad rewritten history and migration changes.
- **Database target:** Recommended: stage and prove the sequence before a separately reviewed production push. Alternative: direct production push, with much higher uncertainty given the current ledger mismatch.
- **Old branch disposition:** Recommended: retain all remote branches until the release is verified, then review each for archival/deletion. Alternative: align them immediately, risking loss of unique work.

## Not verified

- The actual live schema, backup/restore readiness, deployment SHA, and the meaning of remote ledger entry `20251026`.
- Whether all 25 local-only migrations are needed, safe, and valid in order.
- Production registration submission, database writes, email delivery, and the identities or send states of the three intended registrations.
- Rotation of the formerly exposed service-role key.

**First implementation step:** build the branch and migration inventory, then read the live schema against the ledger before changing Git or Supabase state.
