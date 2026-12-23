# NEXT ROUND PLAN — V20.68.5

## Sole baseline
`VN-Simulator-V20.68.4-Combat-Session-Lifecycle-Candidate.zip`

## Mandatory pre-edit gate
1. Verify archive SHA/CRC and re-run V320, V319, V318, V316, V225, V239 plus selected regression tests.
2. Review V20.68.4 diff and protected-file hash log. Do not reimplement ability UI, ability executor, snapshot readback, or mutual-draw mapping.
3. Do not run Vite production build or Vite/typecheck troubleshooting. This is a permanent project constraint.
4. Audit actual existing reward, event, recovery and save paths before adding lifecycle behavior. If no authoritative reward policy exists, do not invent one.

## Work packages
### P0 — Finish terminal-session command contracts
- Define an explicit escape command contract only after reviewing the game's intended combat semantics: actor eligibility, action cost, opponent response/opportunity, success/failure result, terminal state and event evidence.
- Add terminal-session replay/idempotency and conflicting-command fixtures.
- Keep `escaped` terminal status distinct from `draw`, `won`, `lost`, and `active`.

### P1 — Reward and recovery consistency
- Inventory current reward sources and authoritative event records.
- Specify reward eligibility, settlement identity, idempotency key, rollback and readback before implementation.
- Add interrupted transaction, reload/resume, terminal replay, duplicate reward and rollback fixtures.
- Do not grant rewards from narrative text or UI.

### P1 — Combat intent and progression contracts
- Define sparring vs lethal as explicit combat domain intent, never inferred from affinity/relationship/narrative.
- Define the independent 12-tier battle-skill progression and five mastery realms without conflating cultivation EP, ability tier, ability quality or proficiency.
- Establish old-save fixtures, migration idempotency and rollback before adding persistent fields.

## Non-goals
No monster/animal combat; no dual-mode, relationship or story changes; no actionHandler rewrite; no NPC/payroll/item lifecycle changes; no AI-authored damage/outcomes; no V20.69 advance until the V20.68 acceptance matrix is complete.
