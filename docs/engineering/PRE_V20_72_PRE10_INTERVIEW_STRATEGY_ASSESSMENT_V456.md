# PRE-V20.72.0 / PRE-10 — V456 pre-scene strategy assessment

## Starting checkpoint

Parent: `7dba35391f96461060ad9e7c0e92b5bd962f040736a3dd6610fecef476c9e751` (V455 strategy branches and locks; GitHub Actions #783 passed all 79 workflow steps, including TypeScript, production build, PRE-01–PRE-10 and existing NPC/dual-mode/technique/save regression gates).

## Requirement traced

PRE-10 requires system + AI evaluation of the locked player strategy before any interview scene is generated. The evaluation considers strategy logic and causality, job alignment, targeting of the selected interviewers and relevance of optional item/cash/affection branches. It is distinct from the post-scene interview result panel and final C-layer hiring.

## Implementation

- Adds a versioned, strict AI assessment context and response contract. AI scores only submitted strategy text and its fit to supplied job/interviewer profiles; it cannot produce affinity, skill, wallet, item-ownership, salary, shareholding or hiring values.
- Requires each evidence quote to be an exact, minimum-length substring from supplied source text. Unknown response fields, wrong interviewer IDs, unsupported branch reviews and out-of-range scores fail closed.
- Adds deterministic profession fit using the exact C-application skill IDs and the same category/subcategory/minimum-tier eligibility already enforced by the admission plan. Per job: `min(skillTier / positionTier, 1) × 100`; multiple selected jobs are averaged. This metric does not replace the existing C eligibility rules.
- Reads both directed RelationStore values. Interviewer→applicant affinity is the threshold reference because the interviewer is the decision-maker; applicant→interviewer is also shown separately.
- With one/two selected interviewers all are considered; with three, the two highest interviewer→applicant affinities (CharacterId tie-break) form the threshold reference. Direct reference thresholds: every considered affinity ≥50, or profession fit ≥70. When neither is met, the pre-scene composite reference averages normalized affinity `clamp(avgAffinity / 50 × 100, 0, 100)` and profession fit; the initial composite threshold is 85.
- Marks the threshold preview `finalOutcome: false`. It is not the final interview pass/fail result; final evaluation must happen after the actual interview scene and complete turn readback.
- Computes strategy text quality as the arithmetic mean of AI logic, causality, job alignment, target specificity and average interviewer-targeting scores. Optional branch quality is reported separately, so omitting an optional branch is not penalized.
- Adds protagonist-only `faction.admission.interview.evaluate`. It requires a locked strategy and materialized selected interviewers, snapshots the live relationship/job/item/wallet evidence, invokes AI, then rechecks the source fingerprint, application revision, world version and numeric snapshot before committing the evaluation.
- Uses the existing authoritative mutation transaction, idempotent request ID, application readback and stale-source rejection. The new evaluation is persisted within the existing A/B/C application record.
- Adds a separate UI step and read-only report of AI evidence, directed affinities, skill-fit breakdown and threshold reference. It does not generate a story or erotic scene.

## Evaluation fingerprint lifecycle correction

The assessment fingerprint intentionally covers the semantic evidence snapshot (source application/job fingerprint, locked strategy fingerprint, selected interviewer identities/profiles, current directed affinities, exact profession fit, strategy context and cash/item evidence). It does **not** include the interview record revision or global worldVersion: committing the evaluation itself increments those storage/concurrency counters. Including either counter would make the stored evaluation stale immediately after its own successful write. The source worldVersion remains captured separately in the evaluation for audit, and the authoritative write still uses the original expectedWorldVersion and rechecks the complete semantic fingerprint before commit.

## Protected boundaries

No story/erotic dispatcher or target lists are changed. No scene text is generated; no relationship is created/changed; no item is transferred; no currency is deducted/transferred; no stock/shareholding, faction capital, B membership, employment, permission or hiring fact is created. A later PRE-10 unit must dispatch the actual scene through the existing mode-specific action pipeline.

## Verification

Adds `test:v456-player-interview-strategy-assessment` as a blocking workflow step. It checks schema and evidence validation, deterministic scoring, the top-two rule, relation direction, exact selected skill identity, command registration, snapshot revalidation/readback, UI separation from scene dispatch and no-world-mutation boundaries.

## Status

`IMPLEMENTED / BLOCKING_CI_PENDING / PRE10_PARTIAL`; existing story/erotic scene dispatch, post-turn asynchronous interviewer result panel, one-to-seven-round progression, pass/fail/continue choice, salary negotiation, final C-layer hiring and protagonist-only break-in application remain later PRE-10 engineering units.


CI #784 compile repair: the service import now includes `FactionAdmissionInterviewEvaluationV1`, and the panel request-id union includes `strategy-review`. The repair is wiring-only; assessment behavior is unchanged.


CI #785 wording repair: the panel disclaimer was clarified to use the explicit phrase “尚未生成面试场景”, aligning its wording with the V456 no-scene-dispatch assertion. No evaluation, transaction or gameplay behavior changed.
\n\nCI recovery fix: `V456` semantic assessment fingerprint no longer includes the `interviewers` record revision or global `worldVersion`, preventing the evaluation write from invalidating its own snapshot. The dedicated regression asserts the metadata exclusion while preserving independent optimistic concurrency and the stored source version.\n