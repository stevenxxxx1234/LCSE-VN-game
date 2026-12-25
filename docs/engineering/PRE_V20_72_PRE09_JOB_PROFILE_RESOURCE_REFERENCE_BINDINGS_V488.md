# PRE-09/V488 — Profession Job Profile Cross-Catalog Reference Bindings

## Unit identity

- Unit: `PRE-09/V488`
- Parent: `ff63cb970ee7f80b0f2997a5164ee30137ee56bd4993813e48773c849366ed58`
- Branch: `feature/pre-01-02-technique-progression`

## Delivered

- Adds a shared open-domain reference resolver for Profession Definition `jobProfileIds` and Job Profile requirements across qualification, course, book, tool and facility catalogs.
- Reference states are explicitly `RESOLVED`, `UNKNOWN`, or `CONFLICT`.
- Unmaterialized Qualification/Course/Facility definitions remain UNKNOWN. The current branch has no canonical Book/Tool Definition catalogs, so those links remain UNKNOWN rather than being treated as false.
- A target owned by another Profession Definition or an explicitly retired resource is CONFLICT.
- A Job Profile bound to the same Profession Definition ID but another historical version remains UNKNOWN: the historical profile is preserved, but it is not treated as current.
- SaveBundle validates references and rejects known conflicts while allowing unknown/legacy references.
- WorldStore mutation helpers validate the reference graph at preview, commit and persisted readback for Qualification, Course, Facility and Job Profile mutations.
- Profession Definition create/bulk/update/duplicate/retire bind the Job Profile library revision and revalidate references before commit, inside mutation and after readback.

## Preserved boundaries

This unit validates definitions only. It does not create course sessions, learner completions, Book Items, tool instances, constructed Facilities, vacancies or employment contracts. Existing faction hiring and NPC application flows remain untouched.

## Verification

Adds `test:v488-profession-job-profile-reference-bindings` for tri-state semantics, historical snapshots, owner/retirement conflicts, SaveBundle compatibility and WorldStore transaction gates.


## V488 fixture resource registration correction

The reference-resolver fixture registers its Book and Tool IDs in the owning Profession Definition before constructing the Job Profile. This matches the existing Job Profile domain rule that every resource ID must be declared by the exact profession snapshot; no production validation was relaxed.


## V488 transaction helper newline correction

The first V488 run exposed malformed source line breaks in the WorldStore helper injection. The affected helper block has been rewritten as normal TypeScript functions; preview/commit/readback guards are preserved in the correct transaction positions. No rules or runtime behavior were relaxed.


## V488 alternate-profession fixture correction

The conflict test now selects the repository's actual canonical `profession.life.educator` seed ID. The resolver behavior is unchanged; this only corrects a test fixture identifier to match the live profession catalog.


## V488 Profession Definition command preflight placement correction

The Job Profile catalog revision snapshot and PREVIEW reference check now execute inside each Profession Definition create/bulk/update/duplicate/retire action, immediately after the domain preview. The prior insertion had left these declarations outside the action bodies; this source-only structural repair keeps the intended cross-catalog optimistic revision and readback checks intact.


## V488 TypeScript import correction

`ProfessionJobProfileDefinitionV1` is declared in `professionJobProfileRules.ts`; the reference resolver now imports the type from that owning module. Runtime reference semantics are unchanged.


## V488 update API test correction

The Profession Definition library update command accepts `definitionId`, not `professionId`. The historical-snapshot fixture now invokes the existing exact API shape. Production resolver and transaction behavior are unchanged.


## V488 source-format-independent assertion

The WorldStore PREVIEW contract test now matches the typed call independent of whitespace/formatting, rather than requiring an exact no-space source string. It still requires the reference guard to receive the preview Profession Definition library and the PREVIEW phase. Production transaction code is unchanged.


## V488 assertion escape correction

The previous regex literal retained doubled backslash escapes and still failed to match the correctly formatted WorldStore call. The test now normalizes source whitespace and matches the semantic call fragment. This is test-only; transaction enforcement is unchanged.
