# PRE-FIX-U01 / V553 — Technique effect localization

- Engineering owner: PRE-FIX-U01 (existing canonical owner; no new parallel unit)
- Status: editor dropdown localization implemented; targeted regression test added. Broader UI projection sweep remains open.
- Branch: `audit/pre-v20.72-final-remediation-20270101`
- Baseline: immutable PRE candidate `a5bd44879be467be25ecdf91e20d69b201fad806b712b432cc66a679b0ca9adf`

## Reproduced defect

The technique editor's effect-kind dropdown rendered internal values such as `amplification`, `escape`, `dualCultivation`, and the effect-mode dropdown rendered `state`, `active`, and `passive` directly to players.

## Repair

- Added a typed presentation-label map for all seven persisted technique effect kinds and all three effect modes.
- Updated only the player-facing option labels in `TechniqueLibraryPanel`.
- Kept each option's `value` unchanged, preserving stored enum identifiers, imports, serialization and runtime rules.
- Unknown legacy values now display a Chinese fallback rather than leaking an English internal token.
- No numeric formulas, technique eligibility, dual-mode routing, combat behavior, character authority, relationship authority or content policy were changed.

## Regression

- `npm run test:v553-technique-localization` verifies every supported effect-kind and effect-mode label, unknown-value fallback, and unchanged internal option values.
- Full typecheck/build and the full PRE acceptance workflow are tracked separately by the remediation acceptance workflow.

## Remaining closure

This closes the confirmed raw-English labels in the technique editor only. U01 must still sweep all player-facing technique list/detail/character projections for raw internal effect identifiers before PRE72-001 can be marked fully closed.
