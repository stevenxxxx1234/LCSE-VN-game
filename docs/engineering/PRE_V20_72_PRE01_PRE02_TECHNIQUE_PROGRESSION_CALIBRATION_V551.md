# PRE-01/02/V551 — Technique progression numeric calibration and bounded-time acceptance

Date: 2026-12-31

## Unit identity and non-duplication

- Requirements: PRE-01 technique template/effect matrix and PRE-02 potential/runtime/mastery progression in the V20.72.0 pre-stage specification.
- Unit: `PRE-01/02/V551`.
- V406 already validates the deterministic effect-template matrix; V387 validates progression mechanics and overflow; V335 covers runtime compatibility; V507/V510 cover generated NPC/faction library references. V551 is distinct: it accepts the V2 progression coefficients against the existing cultivation clock and bounded training-action model.
- No coefficient or gameplay formula is changed by V551.

## Accepted V2 coefficient set

| Parameter | Accepted value |
|---|---:|
| Points per runtime rank | 100 |
| Base progression | 1 point / actual training hour |
| Enlightenment bonus | +10% per enlightenment rank above 1 |
| Character-rank gap bonus | +20% per rank between current runtime rank and applicable character capability |
| Successful active-use credit | +1 point per newly credited successful use |
| Maximum training time per action | 24 hours |
| Potential ceiling | Independent from character capability ceiling |
| Spirit technique capability | `min(cultivationTier, spiritTier)` |

The rank-gap multiplier uses character capability, not technique potential. Potential remains a separate upper bound; a lower-potential technique can be caught up/mastered faster by a higher-rank character but cannot exceed its own potential.

## Calibration envelope

- Equal character/technique rank, enlightenment 1: 1 point/hour; one 100-point runtime rank requires 100 hours.
- Equal rank, enlightenment 12: 2.1 points/hour; one rank requires approximately 47.62 hours.
- Maximum rank gap 11 with enlightenment 12: (2.1 \times 3.2 = 6.72) points/hour; one rank requires approximately 14.88 hours.
- A maximum 24-hour action at the maximum modifier yields 161.28 points: from zero proficiency it advances one runtime rank and carries 61.28 points into the next rank. It does not instant-complete the potential ceiling.
- Full potential 12 at character capability 12, simulated through the production calculator:
  - 1-hour training actions: enlightenment 1 = 648 hours; enlightenment 6 = 432 hours; enlightenment 12 = 309 hours.
  - 24-hour maximum actions: enlightenment 1 = 648 hours; enlightenment 6 = 432 hours; enlightenment 12 = 312 hours.
  - For an NPC training one hour per in-game day, these are approximately 648, 432 and 309 in-game days. A player spending 24 hours per action completes the same progression in 27, 18 and 13 in-game days.
- The 24-hour cap is enforced by the production calculator. Active-use credit is a separate one-point increment and is consumed once through the persisted `creditedUseCount` watermark; replaying the same uses adds no second credit.

## Comparison with the existing cultivation clock

The current numeric rule pack retains its existing V1 cultivation formula:

- Tier 1 to tier 2 requires (20 - 4 = 16) cultivation EP.
- Passive cultivation gain is 0.01 EP/hour multiplied by aptitude 1–5 (1× to 3×).
- The first cultivation breakthrough therefore requires 1,600 hours at aptitude 1 or approximately 533.33 hours at aptitude 5.
- A single equal-rank technique mastery (100 hours at enlightenment 1, approximately 47.62 hours at enlightenment 12) is shorter than even the fastest first cultivation breakthrough, but still requires sustained in-world training. This lets a character consolidate a technique before or between cultivation breakthroughs without allowing technique rank to exceed character capability.
- The high-rank gap bonus is a catch-up mechanism for low-rank methods, not a substitute for cultivation progression; the technique's potential ceiling and character capability ceiling remain independently enforced.

## Acceptance rationale

The existing coefficient set is accepted for the V20.72.0 pre-stage because it produces a bounded and explainable envelope:
- one equal-rank runtime rank takes roughly 2–4 days of continuous player training or 48–100 NPC training days, depending on enlightenment;
- the maximum catch-up rate accelerates older/low-rank methods but still consumes real in-world hours and cannot bypass potential/capability ceilings;
- active use credit is small (one base-hour equivalent) and idempotent;
- no change is made to the existing cultivation EP curve, technique effect matrix, dual-mode rules, female-only gates, or save compatibility.

This is a PRE-stage coefficient acceptance, not a claim that all future V20.74–V20.80 world-balance data has been finalized. Later balancing may add telemetry and new content, but must be versioned and must not silently retune V2 saved progression.

## Tests and CI

- `tests/v551-technique-progression-calibration.test.mjs` exercises the production calculator for equal-rank, maximum-gap, 24-hour action, potential-ceiling, active-use watermark, replay idempotency and full 12-rank mastery envelopes.
- It compares the production technique progression against `PASSIVE_EP_GROWTH_V1` and `TIER_ENERGY_VALUES`; no duplicate formula implementation is used for assertions.
- Runner: `npm run test:v551-technique-progression-calibration`.
- Dedicated Full PRE workflow step runs V551 after V550 and before the expensive PRE-11 long-span cruise.
- **Status: CALIBRATION_ACCEPTED / UNIT_TEST_VERIFIED / FULL_TYPECHECK_VERIFIED / FULL_PRE_CI_PENDING.** The V551 script passed its dedicated test in Browser Run #87 (`52858634690`, HEAD `392ffd97`, step 7), reporting 648/432/309 one-hour-action hours and 648/432/312 maximum-action hours for enlightenment 1/6/12. The authoritative Full PRE V551 gate remains in Run #1520 (`52857442253`, HEAD `eedef9a6`); mark CLOSED only after it and all later gates pass.
