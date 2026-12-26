# PRE-04/V499-R1 — Passive-growth offset and immutable V1 tier-rate table

## Defect closed
The ordinary world Tick already applies `calculatePassiveEpGains(character, elapsedHours)` to the protagonist and each selected female NPC. V497 previously applied the full dual-scene target gain after the Tick, double counting the ordinary passive cultivation part.

## Settlement semantics
- The scene formula is the total target cultivation gain for the selected duration.
- V496 now captures each participant's exact ordinary passive cultivation rate by reusing the same `calculatePassiveEpGains(character, 1)` calculator used by the world Tick.
- The immutable, server-authored StorySegment snapshot carries `baselinePassiveCultivationEpPerHour`.
- After the unchanged world Tick, V497 applies only `max(0, sceneTargetGain - ordinaryPassiveGainAlreadyBooked)`.
- Final scene growth is therefore the greater of the scene target and the ordinary passive floor; it is never the scene target plus the same passive gain a second time.
- World Tick cadence, time advancement, passive formulas, ability progression, relationship writes and both mode dispatches remain unchanged.

## Frozen V1 tier rates
These values were calibrated from the current cultivation EP intervals when V1 was established, then pinned so future `TIER_ENERGY_VALUES` edits cannot silently mutate V1:

| Cultivation tier | EP/hour |
|---:|---:|
| 1 | 0.01 |
| 2 | 0.04 |
| 3 | 0.2 |
| 4 | 1 |
| 5 | 5 |
| 6 | 25 |
| 7 | 125 |
| 8 | 625 |
| 9 | 3,125 |
| 10 | 15,625 |
| 11 | 78,125 |
| 12 | 390,625 |

A future balance change requires a new ruleset version.

## Evidence
- V496 arithmetic tests verify all twelve pinned rates, each contribution's ordinary passive baseline, and the conservation equation for final scene growth.
- V499 source-boundary test verifies that the immutable snapshot carries the baseline, standard Tick completes first, and settlement uses only the remainder.
- CI #929 (`51963655777`) validated the V499 implementation at HEAD `f272af713d1bf1b87df85fe099e880f8a39e858e8cfec60de7b070b5b698e673`: `success`, 130/130 steps, including full TypeScript, production build, V496—V499 and existing regressions. https://github.com/stevenxxxx1234/LCSE-VN-game/actions/runs/51963655777

## Still open
Real browser execution and fault-injection tests for the hidden checkpoint (mid-participant failure, rollback, retry/replay, and authoritative readback) remain necessary before PRE-04 can be closed.
