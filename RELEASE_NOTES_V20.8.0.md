# VN Simulator V20.8.0 — Release Notes

**Baseline:** V20.7.0  
**Primary scope:** P2 numeric-rule consistency foundation  
**Architecture alignment:** versioned deterministic rules in Game Domain Kernel; no gameplay formula is delegated to AI.  
**Save schema:** 21 (unchanged)

## 1. Why this iteration comes before skills, combat, economy and deeper NPC simulation

The two approved plans prescribe the sequence P0 engineering/runtime baseline → P1 canonical domain architecture → P2 quantitative rules → P3 item/equipment/skills/techniques → P4 full combat → P5 professions/economy/assets → P6 dynamic world/AI → P7 stability → P8 final client. Current source already contains partial scaffolding across several later phases, but the order of implementation does not mean those phases have passed their acceptance criteria.

The numeric layer must be made consistent before learning thresholds, cultivation techniques, combat scaling, wages/asset valuations and autonomous NPC progression can safely rely on it. Implementing all four requested gameplay systems before resolving this layer would multiply incompatible assumptions.

## 2. Numeric rule pack V1

Added `domain/numericRulePack.ts` as the authoritative versioned source for the existing twelve-tier EP scale and its four sub-stages.

### 2.1 Twelve-tier cap decision

The current code and the optimization table use twelve non-zero ranks plus rank 0 (unranked), with the existing full-rank sequence ending at `195,312,500 EP`:

`4, 20, 100, 500, 2,500, 12,500, 62,500, 312,500, 1,562,500, 7,812,500, 39,062,500, 195,312,500`.

The original `框架.docx` prints a duplicate “十阶” line and labels `976,562,500` as “十二阶”. If the sequence is counted strictly as consecutive ×5 steps from rank 1 = 4, that value would be the thirteenth non-zero step; the source document's printed labels conflict with the current code and the optimization table. V20.8 therefore keeps `195,312,500 EP` only as the conservative compatibility profile for existing saves. This is **not** a final product-level resolution of the source-document ambiguity. No existing character EP is multiplied, rewritten or clamped during load.

### 2.2 Four sub-stage boundaries

The four displayed stages now use one shared interval mapping:

- 初境: up to 25% of the current rank interval
- 中境: above 25% and up to 50%
- 后境: above 50% and up to 75%
- 圆满: above 75% and up to 100%

This matches the original framework's first examples (rank 1: 1/2/3/4 EP; rank 2: 8/12/16/20 EP) and the optimization table's explicit recommended 25/50/75/100 rule. The old 50/70/90 classification thresholds were inconsistent with `getEPForTier()` and are removed.

**Important mathematical clarification:** EP is a continuous authoritative value. A four-stage label is a lossy display projection. An arbitrary continuous EP value cannot be reconstructed exactly from only `{tier, subTier}`. The exact EP therefore remains stored and authoritative; stage labels are not used to overwrite it unless the player explicitly edits a displayed stage.

### 2.3 Defensive corrections

- `getTierFromEP(NaN | +Infinity | -Infinity | negative)` now resolves to unranked rather than incorrectly promoting invalid input to the maximum rank.
- Rank boundaries are inclusive at the 25/50/75/100% points; all 48 tier/sub-tier boundary projections are exhaustively tested for `getEPForTier()` / `getTierFromEP()` consistency.
- Invalid rank integers do not index arbitrary energy entries.
- `calculateCombatStats()` now preserves explicit `0` as authoritative instead of replacing it from the displayed tier.
- Corrupt persisted EP values (`NaN`, infinities, negative values, or non-numeric payloads) are rejected for calculation and fall back to the validated tier projection, preventing non-finite values from contaminating derived combat statistics.

## 3. Preserved behavior and data compatibility

- `SCHEMA_VERSION` remains 21.
- No new persisted character fields were introduced.
- Existing `cultivationEP`, `spiritEP`, and derived EP fields remain intact.
- This iteration does not modify relationships, affinity calculation, story mode rules, erotic mode rules, adult-domain prompts, status cards or panels.
- No new `normalRelations` / `eroticRelations` data models are introduced.
- V20.7.0 NPC schedule/LOD/catch-up code is retained unchanged.
- V20.5.0 economy sale/passive-income behavior is retained unchanged.

## 4. Architecture audit and correct remaining sequence

### P0 — engineering/runtime baseline: NOT PASSED

The supplied source ZIP has no installed dependency tree and no lockfile. An npm install attempt timed out in this environment; complete `typecheck`, Vite production build and Windows/browser runtime verification remain unavailable. A source ZIP smoke test is not a substitute for a production build.

### P1 — canonical domain kernel: PARTIAL

Stable character IDs, typed GameCommand envelopes, world-version checks, DomainEventJournal, turn snapshots and save bundles exist. However, persistent Zustand stores remain multiple state holders; GameCommand handlers are still closure-based and distributed among stores/services; the full single-authoritative-state kernel and migration of all writes are not finished. `stores/useAssetStore.ts` remains empty; asset data is nested under each character's `PlayerAssets`.

### P2 — quantitative rules: PARTIAL, advanced in this release

This version fixes one foundational inconsistency: tier caps and EP/sub-stage projection. Still outstanding: full aptitude-efficiency specification, enlightenment growth, attribute derivation authority, lifespan rules, all derived-stat boundaries and manual-edit-to-EP synchronization tests.

### P3 — items/equipment/skills/techniques: PARTIAL

Inventory and base equipment legality exist. A real skill/technique learning lifecycle, book study, knowledge records, training, activation requirements, consumable/effect semantics, crafting recipes and skill-to-profession links remain unimplemented.

### P4 — full combat: PARTIAL

A deterministic basic-attack resolver exists. Full combat sessions, multi-turn state, defense actions, skill/technique actions, status effects, resource costs/cooldowns, rewards and complete persistent combat logs remain unimplemented.

### P5 — professions/economy/assets: PARTIAL

Passive asset income and transactional 75%-value bag-item sale exist. Purchases/shop stock, asset ownership transfers, payroll, employment lifecycle, business operations, stock market/holdings, transaction ledger UI, and full wealth accounting remain unimplemented. Existing `AssetScreen` is a read-only summary.

### P6 — dynamic world/AI: PARTIAL

NPC weekly schedule projection, LOD and bounded time catch-up exist. NPC goals, five-layer memory, belief vs canonical facts, autonomous work/social/travel/training/trade, faction/economic simulation and event-target lifecycle remain unimplemented.

### P7 — stability: NOT PASSED

Focused tests exist, but full production build, browser/Windows end-to-end, long-run many-NPC/multi-save stress, replay and AI-provider failure tests remain outstanding.

### P8 — final platform: NOT STARTED

The current project remains React/Vite browser-based. Unreal 3D client and final Windows desktop packaging are not implemented.

## 5. Recommended continuation order

1. P0: reproducible dependency lock/install, complete TypeScript check, production build, browser and Windows launch certification.
2. P1: canonical Game Domain Kernel, typed handler registry, aggregate/entity versioning, single authoritative write boundary; migrate all domain writes before adding more gameplay complexity.
3. P2: finish quantitative rules and attribute derivation with a versioned RulePack; no formulas should be inferred by the AI.
4. P3: complete book-based skill/technique learning, training, activation, equipment and knowledge ownership.
5. P4: full deterministic multi-turn combat using P2/P3 outputs.
6. P5: unified economy ledger, item/asset purchase-sale, ownership, business income, employment lifecycle and monthly payroll.
7. P6: NPC goal/memory/action pipeline and event-driven faction/market/world simulation.
8. P7: long-running regression and save/replay hardening.
9. P8: Unreal/desktop client after the domain kernel stabilizes.

This ordering is deliberately different from simply adding the four visible systems in parallel. Skill learning depends on authoritative values and item ownership; combat depends on skills, techniques and stable derived stats; payroll and trading depend on canonical transactions and world time; autonomous NPC economic actions depend on all of those deterministic systems.

## 6. Tests and validation

V20.8 adds `tests/v208-numeric-rules.test.mjs` and `npm run test:v208-numeric`. It verifies:
- the numeric rule pack ID, twelve-tier sequence and cap;
- rank 1/2/3 stage values from the framework examples plus all 48 tier/sub-tier boundaries;
- inclusive boundary behavior;
- NaN, infinities and negative EP guards;
- saturation above the rank-12 cap;
- explicit zero EP remains authoritative in derived combat stat calculation.

The seven-suite regression run, strict compile of the changed numeric modules, 94-file TypeScript/TSX syntax scan (0 diagnostics), protected-file SHA-256 comparison, ZIP integrity check and clean-extract package smoke test all passed. Full project dependency installation/typecheck/build/runtime certification is still blocked as described in section 4. The numeric pack is the current compatibility profile; the duplicated rank label in the source framework remains a product-level ambiguity requiring final confirmation. This is a source installation candidate, not a certified stable runtime release or precompiled EXE.
