# Pre-V20.72.0 — Technique Potential, Runtime Rank and Mastery Contract

Status: engineering contract for the preparatory phase; not a release declaration.

## 1. Non-negotiable interpretation from the stage specification

A technique/book's rank is its **potential ceiling**, not a learning/admission requirement based on the character's current cultivation rank. A character at cultivation rank 3 may learn, own, equip and select a rank-7 main cultivation method. The method begins at runtime rank 1 and can be trained only up to runtime rank 3 while the character remains rank 3. It must not be rejected, hidden, unequipped or made wholly ineffective merely because its potential exceeds the character's current rank.

The character's rank is a ceiling on the method's *current runtime rank and effects*, not a gate on possession or learning. Explicit authored `minimumCultivationTier` requirements remain separate rules and continue to apply when present. Existing enlightenment/aptitude/prerequisite requirements remain separate and are not silently removed by this rank separation.

For spirit-related methods, current runtime rank must not exceed either the character's cultivation rank or spirit rank. The effective ceiling is the lower of the two, further bounded by the book's potential. This applies to spirit cultivation, spirit attack and spirit defense techniques.

## 2. Distinct rank dimensions

- `potentialTier`: highest rank supported by the source book / technique definition.
- `tier`: attained technique mastery/runtime rank (for newly learned potential-ranked techniques, starts at 1).
- Character cultivation rank: maximum current runtime rank for ordinary techniques.
- Character spirit rank: an additional maximum for spirit techniques; it never replaces the cultivation ceiling.
- `qualityTier`: rarity/quality, independent of both rank dimensions.
- `proficiency` and mastery sub-realm: progress within the currently attained technique rank; not a substitute for cultivation EP, spirit EP, quality or book potential.

Legacy records without `potentialTier` are ambiguous because the historical `tier` field represented both book rank and attained rank. Migration must preserve the historical value as the initial potential ceiling and must not grant an automatic rank-up. Runtime effects must be bounded by the character's current capabilities. No destructive save rewrite or rank reset is allowed without a versioned migration and proof of compatibility.

## 3. Training progression requirements

Each technique rank has four ordinary mastery realms: 初境、中境、后境、大圆满. At the character's current runtime ceiling, completing 大圆满 unlocks the additional 超然境 and its configured effect bonus. When the character later advances beyond the technique's previous ceiling, a completed 超然境 rolls forward to the next technique runtime rank at 初境; the technique must not remain permanently stuck at the former character ceiling.

Training progress is determined by all relevant factors specified in the stage document:

1. a deterministic base rate derived from the character's fixed enlightenment value;
2. a gap bonus based on the difference between the character's current supported rank and the technique's current running rank: each rank of gap adds 20% of the base rate (e.g. a rank-3 character training a rank-1 technique receives +40%; at rank 2 the bonus is +20%; at rank 3 it is +0%);
3. actual training time;
4. successful uses of an active technique, counted exactly once (not re-awarded every training session).

The coefficients, rounding, caps, and progression contract are versioned, deterministic and covered by tests. The implementation keeps non-technique combat/profession progression semantics unchanged.

## 4. Runtime effects and execution

Passive stat projection, selected main/spirit methods, active combat techniques, secret-art effects, and any future scene-specific effects use one shared effective-runtime-state resolver. The resolver clamps effect rank to potential and the relevant character ceilings without mutating or destroying the stored potential/mastery record. A high-potential method remains usable at the character's lower rank.

Female-only and dual-cultivation flags are orthogonal eligibility/scope constraints. This rank work must not alter the existing dual-mode dispatch, the original dual-scene flow, or the absolute content restrictions. A dual-cultivation marker remains female-only and scene-scoped; it must never become an enemy/combat effect.

## 5. Required regression matrix

- Rank-3 character learns, owns, equips and selects a rank-7 main method; it runs at rank 1 initially and never above rank 3.
- The same method progresses rank 1 → 2 → 3 through mastery; character breakthrough to rank 4 allows the method to roll forward to rank-4 初境.
- A character below the book's potential is not rejected solely for cultivation-rank mismatch.
- Explicit `minimumCultivationTier`, enlightenment, aptitude and prerequisite rules remain effective independently.
- Spirit method effective rank is `min(potential, attained mastery, cultivation rank, spirit rank)`.
- Legacy save with no `potentialTier` preserves its old value as potential; runtime clamps without downgrading saved state.
- A saved mastery rank above current character rank remains stored; runtime effects are capped and the record resumes when the character catches up.
- Successful active skill uses contribute once; repeated training does not count the same uses twice.
- Four ordinary realms and 超然境 have exact threshold, rollover and effect tests.
- Existing combat-category skill progression, profession progression, dual-mode routing, scene settlement, save/rollback and all original gameplay paths remain unchanged.

## 6. Implemented candidate coefficients (ruleset `technique-progression-v1`)

The current preparatory candidate uses:

- Base: 1.00 proficiency point per actual training hour.
- Enlightenment multiplier: +10% of the base for each enlightenment rank above rank 1.
- Runtime-rank gap multiplier: +20% of the base for each rank between the method's current running rank and the character's current supported ceiling.
- Active skill use: +1.00 proficiency point per successful use not previously credited; `masteryUsesProcessed` makes this idempotent across repeated training, save/load and NPC task retries.
- Four ordinary realms are represented by the existing 0–100 progress band (each 25 points advances 初境/中境/后境/大圆满). Completing the band at the current character ceiling sets `subTier=5` for 超然境.
- Supernal effect multiplier: 1.25× on rank/quality/proficiency-derived technique bonus fields. Authored override fields remain separate from derived defaults.
- At breakthrough beyond a completed 超然境, the effective runtime state projects the next technique rank at 初境; the next successful training write persists that rollover.

Formula (before the per-use addition):

`trainingGain = hours × 1.00 × (1 + 0.10 × (enlightenmentTier − 1)) × (1 + 0.20 × max(0, runtimeCeiling − runningTier)) + uncreditedSuccessfulUses × 1.00`

These are initial balancing coefficients for the preparatory build, not a claim that final game balance is complete. They remain centralized in a versioned ruleset constant and are covered by deterministic boundary tests.
