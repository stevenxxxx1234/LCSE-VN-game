# VN Simulator V20.8.0 — Architecture Implementation Status

## Baseline and intent

- Source baseline: V20.7.0
- Release: V20.8.0
- Numeric RulePack: `vn-simulator.numeric.v1`
- Persistent save schema: 21 (unchanged)
- Primary phase advanced: P2 quantitative rules, first foundational slice

## Evidence-based review

The original architecture blueprint requires a modular Game Domain Kernel, canonical game state, deterministic rules, AI proposal-only authority, a separate LCSE control plane, World Scheduler, event journal/snapshots and staged migration. The content optimization plan prescribes P0 through P8 in order. V20 source has partial implementations across P1–P6, but those are not phase-complete.

| Phase | Current status at V20.8.0 | Remaining acceptance gap |
|---|---|---|
| P0 Engineering/runtime | Blocked | No package lock/dependency tree in source archive; no complete install, typecheck, Vite build, Windows/browser E2E |
| P1 Core architecture | Partial | Multi-store authority remains; handler closures distributed; not every write passes one kernel registry; asset store is empty |
| P2 Quantitative rules | Partial; EP mapping improved | Aptitude/insight/lifespan/attribute formulas and full derived-stat authority still need a versioned, tested specification |
| P3 Items/skills/techniques | Partial | Learning, study, training, activation, recipes and knowledge ownership lifecycle not complete |
| P4 Combat | Partial | Only deterministic basic attack slice; full session/turn/action/effect/reward/log flow missing |
| P5 Professions/economy | Partial | No full market, purchases, payroll, employment, business operation, stock trading or transaction ledger |
| P6 Dynamic world | Partial | NPC schedule/LOD/catch-up exists; goals/memory/autonomous action/faction & market simulation incomplete |
| P7 Stability | Not passed | Long-run stress, full browser/Windows E2E and save replay still unverified |
| P8 Final client | Not started | Unreal 3D and final Windows desktop distribution absent |

## Numeric RulePack V1 decisions

| Rule | V20.8.0 behavior | Rationale |
|---|---|---|
| Non-zero rank count | 12 | Product code and content plan specify a twelve-tier system |
| Rank 12 full EP | 195,312,500 compatibility profile | Current code and optimization table cap; original framework labels 976,562,500 as rank 12 despite the duplicate rank line, so final product lock remains pending |
| Sub-tier progress | 25%, 50%, 75%, 100% | Content plan's default proposal and original framework rank 1/2/3 examples align with interpolation within each tier interval |
| EP authority | Continuous EP fields remain authoritative | Four labels cannot invert arbitrary continuous EP exactly; labels are a projection only |
| Corrupt EP fields | Non-finite/negative/non-number rejected for derived calculations | Safe fallback to validated tier projection; explicit zero remains valid |
| Invalid EP | NaN/±Infinity/negative → unranked | Prevents invalid numeric values being interpreted as maximum progression |
| Explicit zero EP | Preserved | Nullish fallback prevents zero from being treated as missing |

## Files changed

- Added `domain/numericRulePack.ts`
- Updated `services/systemCalculator.ts`
- Updated `domain/version.ts`, `VERSION`, `package.json`, `README.md`
- Added `tests/v208-numeric-rules.test.mjs`
- Updated test scripts to include `test:v208-numeric`
- Added release, roadmap, baseline and change documentation

## Preserved interfaces and behavior

- No save schema bump; no new persisted fields.
- V20.7 weekly schedule, LOD and catch-up implementation unchanged.
- V20.5 passive-income and item-sale policy unchanged.
- Relationship and both-mode rules/prompt/status implementations unchanged.
- No change to adult-domain behavior.

## Validation status

- New numeric RulePack and calculator strict TypeScript compile: PASS.
- New numeric rule regression suite: PASS.
- Full historical test suite: recorded in the release baseline after final run.
- Full package dependency installation/typecheck/build/Windows-browser runtime: BLOCKED / NOT VERIFIED because npm dependency installation timed out and the environment does not contain the complete dependency tree.

## Remaining numeric decision

The original `框架.docx` has a duplicated rank label and labels 976,562,500 as rank 12, while the current code and optimization table use 195,312,500. V20.8 keeps 195,312,500 as a conservative compatibility profile only; the source-document ambiguity remains open for final product confirmation.

## Next release gate

Do not implement new skill, technique, combat, payroll, stock or NPC autonomous write paths until P0/P1 entry points and P2 numeric specifications are sufficiently stable. Next priority is reproducible dependency/build validation followed by the canonical Game Domain Kernel migration.
