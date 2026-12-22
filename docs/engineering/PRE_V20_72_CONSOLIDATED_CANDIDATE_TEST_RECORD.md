# Pre-V20.72.0 — Consolidated R1 Candidate Test & Change Record

Updated after interruption recovery. This record supersedes earlier test-status wording where it differs.

## Tested working copy

- Authoritative input archive remains R1: `VN-Simulator-V20.73.72.4-R1-Root-Cause-Fixes-Candidate.zip`.
- SHA-256: `ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`.
- All candidate edits and experiments were confined to an isolated local working copy derived from R1.
- The original R1 archive has not been modified.
- The GitHub working branch still contains engineering documentation and patch records only; the complete source tree is not yet present in the repository.

## Candidate source changes in the local working copy

1. `domain/techniqueRules.ts`: removed dual-cultivation scene growth bonus from general additive character runtime effects; added a separately bounded resolver for explicitly selected dual-scene abilities after a positive female-NPC eligibility result. The existing dual-mode dispatch and interaction panel were not changed. **The scene settlement caller is not yet implemented**, so this closes the solo-growth leak but does not yet complete dual-scene progression.
2. `VERSION` and `domain/version.ts`: corrected the visible game release string from stale `20.73.72.1` to `20.73.72.4`. `package.json` remains the valid npm SemVer `20.73.72+4`; this is not a save-schema change.
3. Test-only updates:
   - V213 category assertions now match the current R1 ability catalogue already exercised by V335/V338.
   - V220 and V242 correctly compare the four-segment game release `20.73.72.4` with npm SemVer `20.73.72+4`.
   - V228 source guard follows the actual `importFullSave → commitStoryArchiveActivation → idbCompareAndWriteManyAtomic` path instead of a removed function name.
   - V249 accepts the valid SemVer build-metadata form.
   - V306/V308/V311/V314 read-only test doubles use current authoritative DB `vn_simulator_persist_v10`; the production one-time v9 → v10 migration source and code were not changed.

## Verification after those changes

- All **107 test scripts listed by the package.json `test` aggregate** were executed individually against the isolated working copy and each printed its PASS result.
- The specifically updated groups were re-run after correction: V213, V220, V228, V242, V249, V306, V308, V311 and V314.
- Additional direct checks for V311 and V314 production provenance wrappers passed, including readonly-only behavior and fault-injection cases.
- The full serial `npm test` aggregate was also attempted after corrections. It exceeded this execution environment's 300-second limit around `test:v255c-payroll-integration`; no failing assertion was observed before termination. Therefore, aggregate completion is **not certified** even though every component was independently executed and passed.
- V315–V324 combat/execution slices and V325–V330 follow-on domain checks also passed when separately run. The most recent full aggregate invocation did not reach these late groups before timing out; their independent pass evidence is from their isolated runs.
- `npm run typecheck` remains blocked because project dependencies are not installed and `vite/client` type definitions are absent.
- `npm run build` remains blocked because Vite is not installed.
- A clean dependency install attempt was blocked by DNS `EAI_AGAIN registry.npmjs.org`; R1 includes no npm lockfile.
- No browser UI E2E, Windows E2E, real browser IndexedDB, long-span cruise equivalence/stress, or old-save migration in a real browser has been certified.

## Reconfirmed root-cause distinction

The pre-stage technique system has two different, still-unresolved concerns:

1. **Dual bonus scope leak (bounded fix in local candidate):** general equipped dual techniques previously contributed to ordinary passive solo cultivation. That contribution is now excluded from the character-wide runtime calculation. The explicit dual-scene resolver is intentionally not called until the whole dual interaction participant, skill-selection, time settlement, transaction and readback flow has been fully traced.
2. **Technique potential rank vs runtime rank (not yet changed):** current `AbilityRecord.tier` is still shared by book potential, learning gates, training mastery and runtime effect calculations. The stage-expansion document explicitly requires a rank-7 book to be learnable before the character reaches rank 7, while its running rank cannot exceed the appropriate character rank. This is a larger cross-cutting migration touching book learning, NPC book study, insight, player/NPC practice, loadout/effects, faction offers, combat, saves and UI. It must be implemented as a versioned compatibility change, not a field rename or single helper patch.
3. **Spirit technique runtime cap (not yet changed):** the current NPC practice and player training paths pass cultivation rank as the only runtime ceiling. The stage document requires spirit-class techniques to use the spirit progression/rank while remaining within the documented cultivation ceiling. This needs explicit dual-cap tests and save/contract compatibility, and is not proved by existing V336 slot/EP tests.

## Release gate

This is still a preparatory engineering audit candidate, not a player-ready stage build. The source-level changes have focused test evidence, but the full app typecheck/build, serial aggregate completion, browser runtime, Windows runtime, save migration and long-horizon world simulation are outstanding. No version is marked release-ready or bug-free until those gates are closed.
