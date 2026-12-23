# VN Simulator — Architecture Gap Review and Upgrade Order (V20.8.0)

## Executive decision

Do not build economy, skill/technique, full combat and autonomous world simulation in parallel. The existing data model and write paths are not yet authoritative enough to support four simultaneous expansions without creating duplicate rules, inconsistent ownership or save corruption.

Adopt the source plans' dependency order:

**P0 runtime baseline → P1 canonical Game Domain Kernel → P2 numerical RulePack → P3 items/skills/techniques → P4 combat → P5 professions/economy → P6 dynamic world → P7 hardening → P8 final client.**

## Why this order is safer

- Skill eligibility and progression use cultivation/insight tiers and book/item ownership.
- Combat consumes character attributes, equipment, learned skills, techniques, resources and status effects.
- Employment wages, business yields, trading and ownership transfer require stable entity identity, currency rules, transaction IDs and world-clock boundaries.
- NPC autonomy must use the same lawful skill, combat, economy, faction and event commands as the player; an NPC scheduler must not invent separate rules.

## Existing implementation evidence

### P0

`package.json` defines Vite/React/TypeScript dependencies but the supplied source release has no lockfile or installed dependency tree. npm install timed out in this environment. Complete typecheck/build is therefore not certified.

### P1

There are stable character IDs, entity versions, GameCommand envelopes, world-version conflict checks, DomainEventJournal, save bundles and shared turn snapshots. But `GameCommandExecutor.execute()` still receives handler closures from individual stores/services. Multiple persisted Zustand stores remain separate state holders. `stores/useAssetStore.ts` exports an empty module; asset records are nested in `Character.assets`. This is a staged migration, not yet one canonical domain-state repository.

### P2

`services/systemCalculator.ts` contains EP, aptitude and combat-stat formulas. The original framework and current content plan show a mismatch in the printed tier cap and the sub-tier definitions. V20.8 resolves the rank/stage projection while preserving existing stored EP. Other formulas remain un-frozen and must be audited before downstream systems use them.

### P3

`Skill` currently stores only ID/name/description/type/tier/subTier/currentEP. `ItemType` has several book categories and equipment slots exist, but the full learning/training/activation lifecycle is not present. The old framework provides learning constraints (book tier must not exceed enlightenment; book study consumes time; skill rank follows studied book rank), but book-consumption policy, repeat-study behavior and skill effect semantics still require an explicit versioned spec before committing state changes.

### P4

`combatCalculator.ts` resolves one deterministic basic attack. `combatService.ts` wraps one attack in a turn transaction. There is not yet a persistent combat session, turn order/action points, defend/dodge actions, skill/technique costs, timed status effects, win/loss resolution, rewards and full combat history.

### P5

`domain/economy.ts` covers passive income and bag-item sale. It does not cover buying from a market, shop inventory, jobs, payroll, asset title transfer, stock exchange, investment portfolios or a full ledger. `AssetScreen` only displays current values; no canonical asset-market command layer exists.

### P6

`worldScheduler.ts` supports weekly NPC schedule projection, LOD and bounded catch-up. It does not yet execute jobs, travel, training, social goals, trade, faction operations or memory updates through deterministic domain commands.

## Versioned decision register

1. Preserve save schema 21 until a true persisted-state migration is required.
2. Keep continuous EP fields authoritative; tier/sub-tier is a derived display projection.
3. Compatibility profile: retain the current twelve non-zero ranks and code cap of 195,312,500 EP for existing saves. The original framework labels 976,562,500 as rank 12 but contains a duplicated "10th tier" line; the source documents therefore remain ambiguous. V20.8 does not migrate or scale old EP values. Final product lock of the rank cap remains pending explicit resolution of that source-document discrepancy.
4. Use 25/50/75/100% progress boundaries for the four sub-stages.
5. Do not invent skill effect multipliers, combat formulas, salary/calendar policy or stock-price equations in AI prompts. Each must be deterministic and versioned in the Game Domain Kernel.

## Next implementation gates

### Gate 1 — P0

- Obtain a reproducible package lockfile from a functioning registry or approved dependency mirror.
- Install all dependencies from a clean checkout.
- Pass full `npm run typecheck` and `npm run build`.
- Launch browser app and Windows start script; test old-save import.

### Gate 2 — P1

- Establish canonical `GameWorldState` aggregate/read model.
- Centralize command handler registration and input/output contracts.
- Ensure handlers validate and calculate before any write.
- Ensure transaction rollback covers every participating domain.
- Migrate all gameplay writes, while keeping UI state as projections.
- Migrate remaining name-based operations to stable IDs.

### Gate 3 — P2

- Freeze aptitude, enlightenment, lifespan and all derived-stat formulas.
- Add property/boundary tests and versioned migrations.
- Ensure manual stat edits update canonical EP via one path.

### Gate 4 — P3

- Implement item ownership, book eligibility, study-time cost, learn records, skill progression, practice, activation, resource costs, technique unlocks and knowledge-storage semantics.
- Provide a learning result event and reversible command.

### Gate 5 — P4

- Implement persistent combat session + deterministic turn engine.
- Integrate equipment, skills and techniques.
- Implement damage/defense/status/resources/defeat/reward/log with snapshot rollback.

### Gate 6 — P5

- Canonical transaction ledger and balance reconciliation.
- Shop/market offer stock, buy/sell, asset owner transfer.
- Employment lifecycle and monthly payroll; resignation must stop future wages.
- Business revenue settlement and stock trade/valuation formulas.
- Every transaction queryable and idempotent.

### Gate 7 — P6/P7

- NPC goals and target lifecycle; separate canonical facts from NPC beliefs and memories.
- Reuse player commands for autonomous NPC job, travel, training, social, faction and economy actions.
- LOD-aware event simulation and save/replay stress tests.

### Gate 8 — P8

- Only after the kernel is stable, select Unreal/other client and build final Windows/3D presentation.
