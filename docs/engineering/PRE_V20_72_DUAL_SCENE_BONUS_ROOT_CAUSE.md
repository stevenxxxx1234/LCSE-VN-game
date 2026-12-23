# Dual-Cultivation Effect Scope — Root-Cause Finding and Candidate Patch

## Finding

R1 currently includes `dualCultivationGrowthBonusBps` in the shared additive runtime-effect keys. `resolveTechniqueRuntimeBonuses()` therefore adds the value from equipped dual auxiliary/secret techniques to a character-wide runtime bonus. `domain/numericCalculationRules.ts#calculatePassiveEpGains` then adds that value to ordinary passive cultivation gain:

`cultivationEPGain = baseGain × (1 + cultivationGrowthBonusBps + dualCultivationGrowthBonusBps)`

The R1 test `tests/v335-technique-runtime.test.mjs` explicitly expected a female NPC's equipped dual auxiliary technique to increase ordinary solo passive cultivation. That test expectation contradicted the stage-expansion rules, which state that every dual-tag technique is female-only, scene-bound, must not affect fighting/opponent scenes, and contributes its extra cultivation multiplier only inside the dual-cultivation scene. The general dual interaction entry and existing story-mode dispatch are preservation boundaries and were not changed.

## Candidate correction made in isolated R1 working copy

- Removed the dual-scene bonus from the general additive runtime key list, preserving the existing runtime result field at zero for compatibility.
- Added `resolveDualCultivationSceneBonusBps()`, a bounded resolver intended only for explicitly selected dual-scene abilities and only after an authoritative female-NPC eligibility check. It rejects unsupported effect-profile versions and caps each technique at 7,500 bps and the combined scene bonus at 15,000 bps.
- Tightened profile validation for current R1 dual auxiliary and dual secret-art categories: they must have the female-NPC-only marker, a valid scene-only multiplier, and must not carry combat, defense, mobility, solo cultivation/spirit growth, lifespan or unrelated one-time effects.
- Updated the existing V335 test to prove that ordinary passive cultivation is unchanged, the explicit scene resolver is the only route to the dual bonus, and non-dual combat/insight/learning policies remain intact.
- Did not add dual-tag main-heart authoring. R1 has no end-to-end authoring/validation path for it yet; that item remains a later roadmap gap and must be implemented with the matching editor/book/insight/learning gates rather than a partial marker alone.
- Did not wire a scene settlement, change the dual shortcut, change the current interaction panel, alter either mode's dispatcher, or add narrative text. The existing generic action remains on its original path. Scene selection/settlement is still a separate incomplete preparatory requirement.

## Test results on isolated R1 working copy

Passed after the correction:
- `test:v335-technique-runtime`
- `test:v338-npc-insight-rules`
- `test:v336-npc-practice`
- `test:v339-npc-insight-worldtick`
- `test:v340-npc-book-study-rules`
- `test:v341-npc-learning-transaction-integration`
- `test:v342-npc-book-study-worldtick`
- `test:v356-npc-job-search`
- `test:v357-npc-job-application`
- `test:v360-spirit-progression`
- `test:v384-ability-service-store-api`
- `test:v239-dual-mode-preservation`
- `test:v235-global-content-policy`

The TypeScript compilation step embedded in V335/V336/V338/V340 passed. This does not certify full-project typecheck, Vite production build, aggregate suite, browser UI, or Windows E2E.

## Persistence test-fixture finding (separate test-only patch)

R1 production storage uses `vn_simulator_persist_v10` as the current authoritative DB and retains `vn_simulator_persist_v9` only as a legacy migration source. Four isolated tests still mocked v9 for readonly lookups. Their fixture-only correction to v10 passes V306, V308, V311, V314 and V377; no production persistence source code was changed.

## Patch checksums

- Dual-scene scope patch: `c4788920a44a3c97000091378138af1e5d132cf16677a1f0e33f24e25ec1ac37`
- IndexedDB test-fixture patch: `5262f969751223f4885563150c3e99d0926c7fd2254fe10b748a1446ce02b146`

## Status / release limitation

These are candidate source patches applied to an isolated local R1 audit copy. The GitHub working branch still has documentation and patch records only; the full R1 source tree has not yet been imported, and no runnable version is being released or represented as completed. The original R1 archive and `main` branch remain unchanged. Continue with the full dual-scene lifecycle design only after source import and complete participant/transaction/readback tracing.


## 5. Fresh R1 replay and current patchset reconciliation — 2026-12-23

The fresh candidate was reconstructed from the exact R1 archive and replayed on a second clean extraction. The current GitHub artifact is documented in `docs/engineering/R1_SELECTIVE_CANDIDATE_PATCHSET_2026-12-23.md` and stored at `docs/engineering/patches/R1-PRE-V20.72-Selective-Candidate.patch.gz`.

The current candidate includes the original R3 auxiliary/secret-art scene-scope isolation, strengthened fail-closed resolver validation, and regression tests. It intentionally does **not** implement dual-tag main-heart creation. The R1 learning/insight/service pipeline does not yet consistently author, identify, gate, preserve and read back that marker; enabling only a profile flag would create a bypass. That category stays blocked until the complete end-to-end path is implemented in one reviewed change.

The resolver is not called by any verified production dual-scene settlement in R1. Therefore:
- the candidate fixes the incorrect ordinary passive leakage;
- the scene-only resolver is a validated domain building block;
- it does not yet grant the scene-specific bonus during actual dual-cultivation settlement;
- it does not complete PRE-04 and must not be marked implemented/accepted.

The candidate replay passed V335 plus the protected V239 dual-mode preservation, V338/V336/V339/V340/V341/V342 NPC learning/practice paths, V360 spirit progression, V384 service-store API and the global content-policy regression set. Full browser scene settlement, multi-participant calculation, transaction rollback and readback remain unverified and open.
