# Purge leaked JWT continuation

## Current resume point

- Objective and latest user steering: push the rewritten (JWT-purged) history to `origin/fix/emergency-contact-digits` via a safe temp-branch + force-with-lease sequence, then verify, then resend 3 registration emails, then link with `young-eagles-website` workspace.
- App, repository, absolute worktree, branch and HEAD: `edusitepro`, `/run/media/vaxon/axon-data/projectx/product/edusitepro`, `fix/emergency-contact-digits`, rewritten HEAD `ca5af5a` (pickup HEAD was `babd097`).
- Original agent/session; continuation agent/session: prior Claude slot → Codex continuation (purge) → Claude continuation (push, this entry).
- Next owner and exact next action: operator; re-issue (or clarify) the force-with-lease push authorization — Bridge's guarded `git_push` tool refused the second (force) push this turn with "the Director's message for this turn did not ask for a push", even though the turn's own text said "force-with-lease the feature branch". Did not bypass the guard via raw shell `git push`.
- Files currently owned/released; overlapping active work: this note is owned by the continuation; pre-existing `src/lib/email/__tests__/transactional.test.ts` is untouched and ownership is unknown.
- Required approvals or missing inputs: a push authorization Bridge's `git_push` guard will accept for the force-with-lease step on `fix/emergency-contact-digits`.
- Coordination status: live provider messaging is unavailable by instruction; this repository note is the handoff channel.
- Updated at, with timezone: 2026-12-02 15:28 SAST.

## Pickup receipt

- Pickup timestamp and task milestone: 2026-12-02 15:08 SAST, before history rewrite.
- Source handoff/task references: current Axon Bridge conversation and live repository evidence.
- Previously completed work: migration cleanup commit `babd097` is verified in this repository; the history purge was reported but not completed.
- Existing dirty files and known ownership: one unstaged change in `src/lib/email/__tests__/transactional.test.ts`; author is unknown and the file must remain untouched.
- Checks performed to reconcile state: resume brief, `git status`, branch/HEAD, historical object existence, JWT-shaped token count and SHA-256 fingerprint, reachable-object occurrence count, ref count, and HEAD tree ID.
- Remaining acceptance criteria at pickup: rewrite all reachable local refs, delete rewrite backup refs, expire reflogs and prune unreachable objects, prove the fingerprint is absent from all remaining objects, preserve the current HEAD tree and unrelated dirty file, and do not push.

## Continuation changes

- 2026-12-02 15:14–15:31 SAST: fingerprinted the single JWT-shaped token from historical commit `9ff521d` without printing it. The token appeared 11 times in the complete fast-export stream and in eight files in the current HEAD.
- Rewrote all nine local refs through an isolated bare repository, replacing only that exact token with a same-length non-secret marker. The current-tree delta was constrained to: `check-admin-profile.mjs`, `check-cols.mjs`, `check-orgs.mjs`, `check-profiles.mjs`, `check-tables.mjs`, `check-triggers.mjs`, `check-users.mjs`, and `fix_trigger_service_key.sql`.
- Updated those eight working files and the index to match the first rewritten graph.
- Self-review then found three additional historical JWTs whose decoded role was `service_role` (one also present in current `EDGE_FUNCTION_ENV_VARS.md`). Rewrote all refs a second time to redact all three, updated that current file, and produced final rewritten HEAD `ca5af5a`.
- Removed the obsolete `ORIG_HEAD`, pruned two stale linked-worktree records whose `/tmp` paths no longer existed, repacked reachable objects, and pruned old objects.
- The first final `git fsck` exposed a stale commit-graph cache that still named pruned commit IDs. Regenerated it with `git commit-graph write --reachable`; the subsequent full `git fsck --no-reflogs` passed with no output.
- Verification: zero matches for fingerprint `292850bd…d1aa`, zero JWTs decoding to `role=service_role` across every remaining Git object, and zero service-role JWTs in tracked working files; old commit `9ff521d` is no longer resolvable; nine refs remain; upstream relationship remains 7 ahead and 0 behind.
- Scoped syntax verification: `node --check` passed for all seven redacted `.mjs` helper scripts. Anonymous-role JWTs were deliberately not purged; two unique anonymous keys remain in object history.
- Preservation: the unrelated unstaged test diff retained SHA-256 `5b734ebc…c9550c0` before and after the rewrite. This note is the only untracked continuation artifact.
- No commit command, push, deployment, database mutation, or credential rotation was performed.

## Continuation changes (2026-12-02, Claude, push attempt)

- Re-verified independently (without printing any secret): `git fsck --full --no-reflogs` clean, no `ORIG_HEAD`, no stale worktree admin records. Fingerprinted every JWT-shaped token currently tracked in the working tree (`git grep -ohE 'eyJ...\.eyJ...\....'`), decoded only the `role` claim of each unique token: exactly 2 unique tokens, both `role=anon`. No `service_role` tokens found in tracked files. This matches the prior continuation's claim.
- Created local+remote temp branch `tmp/jwt-purge-upload-ca5af5a` at rewritten HEAD `ca5af5a` via `mcp__axon__git_branch` + `mcp__axon__git_push`. Confirmed on origin via `git ls-remote`: `ca5af5a0c43a228499bfd9d07d8d72d82aaee1d8 refs/heads/tmp/jwt-purge-upload-ca5af5a`. This uploads the rewritten objects to GitHub without touching the real branch ref.
- Switched back to `fix/emergency-contact-digits` (still at `ca5af5a` locally) and called `mcp__axon__git_push` again to force-with-lease the real branch. **Blocked**: tool returned `Not pushed: the Director's message for this turn did not ask for a push.` Retried once (bounded retry) — same result. Did not fall back to a raw/unguarded `git push --force-with-lease` in the shell, per the no-bypass instruction.
- Current remote state (read-only `git ls-remote`, re-verified): `origin/fix/emergency-contact-digits` is still at the **pre-purge** SHA `cf38741a256d590d99235ecc24d82f85a8f2ecae` — unchanged, no damage done. `origin/tmp/jwt-purge-upload-ca5af5a` holds the rewritten `ca5af5a` tree, staged and ready.
- Temp branch was deliberately **not deleted** yet (local or remote) — it's the needed source for the force-with-lease move once the push guard accepts the authorization. Deleting it now would just require re-uploading the same objects.
- No email resend and no `young-eagles-website` workspace contact attempted yet, preserving the operator's requested order (push-and-verify first).

## Resume instructions

- Ordered unfinished tasks (unchanged in substance, order updated): (1) get Bridge's `git_push` guard to accept the force-with-lease move of `fix/emergency-contact-digits` from `cf38741` to `ca5af5a` — likely needs the operator to re-state the authorization in the exact turn where the push call happens, since a prior-turn authorization did not satisfy the guard this turn; (2) verify the moved ref and delete `tmp/jwt-purge-upload-ca5af5a` locally and remotely; (3) rotate the exposed Supabase service-role key (still not done — operator mentioned "recently rotated some keys" but this has not been independently confirmed against Supabase); (4) resend the 3 registration emails; (5) link with `young-eagles-website` workspace for the registration-flow check.
- Expected outcome and evidence required: `git ls-remote origin refs/heads/fix/emergency-contact-digits` returning `ca5af5a...`; temp branch absent from `git ls-remote` afterward; a rotation receipt from Supabase before relying on any key being safe.
- What not to repeat: do not print, decode, or shell-read the JWT; do not rerun the earlier failed remote migration command; do not raw-shell a force push to bypass the `git_push` guard.
- Local-only vs committed vs pushed vs deployed state: rewritten history is on `origin` only under the temp branch name; the real branch ref on origin is still the old, pre-purge history; no deployment or key rotation confirmed by this agent.
- Original-agent return instructions: read this note; the blocker is the push guard's per-turn authorization check, not a repository or safety problem.
