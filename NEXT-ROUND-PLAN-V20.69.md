# Next Round Plan — V20.69 (conditional entry)

V20.68.6 closes the safe encounter-identity defect but V20.68 remains NOT FULLY CLOSED because core gameplay policies are absent. Do not label V20.68 complete or silently skip its remaining roadmap requirements.

## Required policy inputs before implementation
1. Escape: eligible actor/state, action cost, opponent response, deterministic success/failure inputs, result consequences, terminal state and event semantics.
2. Encounter intent: explicit sparring/lethal choice and exact defeat/death/resource/relation consequences; never infer from affinity, story text or dual-mode selection.
3. Rewards: winner/loser/draw/escape eligibility, XP/currency/items/loot policy, source ledger, idempotency receipt, rollback and readback.
4. Battle skill: independent 12-tier table and deterministic growth thresholds/formula.
5. Five mastery realms: realm names/order, thresholds, aptitude/enlightenment contribution, training/use gain, caps and migration semantics; remain distinct from cultivation EP, ability tier, quality and proficiency.
6. Persistent battle event/recovery: encounter event identity, command correlation, journal watermark, interrupted transaction behavior, reload/resume and replay acceptance.

## V20.69 entry audit after V20.68 policy closure
- Re-verify V20.68.6 archive SHA/CRC and all targeted combat tests.
- Review roadmap's next phase against actual code; avoid redoing V20.68.
- Inventory world simulation/clock, event causality, location/position and NPC scheduling seams.
- Implement only the next roadmap stage with deterministic domain authority, command/transaction/readback and rollback tests.
- Preserve dual-mode, relationship authority, story adjudication and actionHandler flow. No monster/animal combat unless separately specified.
- No Vite production build, Vite dependency troubleshooting or app-wide Vite/typecheck.

V20.69 work must not begin by treating the unresolved V20.68 gameplay policies as implicitly complete.
