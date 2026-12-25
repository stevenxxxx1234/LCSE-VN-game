# PRE-09/V473 — Career Progression and Profession Policy Editor

## Unit identity

- Unit: `PRE-09/V473`
- Parent: `d6fcaccebf7390afa65f1bb3d9aad518225472785284efa635becb6c391030d5`
- Branch: `feature/pre-01-02-technique-progression`

## Delivered

The Profession Definition browser editor now exposes versioned editing of:

- career promotion rules, including source/target career tiers, skill/qualification prerequisites and minimum service duration;
- profession-to-profession transfer/evolution rules;
- salary policy, including employer-defined or fixed-range policy;
- retirement policy;
- profession uniqueness scope and unique-ability references;
- optional exact-one-target private-service policy and its relationship threshold for resignation review.

The form persists the full typed objects into the next immutable Profession Definition version and relies on the existing domain validator to check types, IDs, career bounds, duplicate rules, required references, salary range consistency, unique-ability binding and private-service shape. JSON parsing failures are surfaced through the editor's normal error state; malformed rules are not silently dropped.

## Safety and mechanic boundaries

- The private-service policy is a profession-template constraint only. It does not assign a particular target Character, create a relationship edge, change affinity, or terminate employment.
- A relationship below the configured threshold only defines when a later system should request a resignation review; this unit does not automate dismissal or contract termination.
- World/protagonist-unique profession or ability claims are metadata, not a reservation. This editor does not allocate a global unique ability, bypass existing ownership, or create an active profession.
- Salary policy describes a profession template. Actual offered/accepted salary remains subject to the existing V466 applicant acceptance receipt and C-layer authorized hire flow.
- Career progression metadata does not mutate Character Ability ranks, cultivation level, existing profession contracts, faction positions or payroll.
- AI locked-field enforcement and the global content policy remain unchanged.

## Verification

- Adds `test:v473-profession-career-and-contract-policy-editor` to the active feature workflow.
- Checks the policy editor controls/update payload and the existing domain validation gates for promotion, transition, salary, retirement and uniqueness.
- Full TypeScript/build and PRE regressions remain part of feature Actions.
- PRE-09 is not yet complete: actual Qualification/Course/Facility/Book/Tool registries, AI proposal generation, world-evolution activation, and employment-side profession-definition binding remain subsequent units.


## V473 test-contract repair

The first full Actions execution reached V473 after V471 and V472 passed, then found one stale source-guard literal in the V473 test: it expected `UNIQUENESS_METADATA_REQUIRED`, while the current catalog validator's stable code is `UNIQUE_METADATA_REQUIRED`. The test now checks the exact current validator code; profession uniqueness validation behavior is unchanged.
