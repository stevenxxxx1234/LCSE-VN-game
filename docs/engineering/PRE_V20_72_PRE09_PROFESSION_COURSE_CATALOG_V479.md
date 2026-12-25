# PRE-09/V479 — Profession Course Definition Catalog

## Unit identity

- Unit: `PRE-09/V479`
- Parent: `c20c3ba7a29da0ec4de4f1e9d594cbbbf0008b31c84715e08f595225ded00029`
- Branch: `feature/pre-01-02-technique-progression`

## Delivered

- Adds a typed, immutable-versioned Profession Course Definition catalog, separate from FactionLearningOffer and from an actual course session/enrollment/completion receipt.
- Each course pins an exact Profession Definition ID and version, career track and minimum career grade; skill-node curriculum is checked against that profession's skill tree.
- Curriculum can reference the profession's required qualifications, prerequisite courses, books, tools and facilities, plus learning objectives, delivery modes, instructor capacity, enrollment capacity, duration and assessment policy.
- Course definitions use append-only records with create/bulk-create/update/duplicate/retire, optimistic definition versions, AI-proposed-only creation and protected-field checks.
- Library validation re-resolves the pinned historical Profession Definition snapshot, so later profession edits do not silently rewrite historical course semantics.
- Prerequisite course graph is cycle-checked; referenced prerequisite courses cannot be retired while another non-retired course depends on them.
- All textual fields reuse the complete global profession text policy; forbidden global content therefore cannot enter through course names, descriptions, objectives or tags.

## Preserved boundaries

- FactionLearningOffer and `studyFactionOffer` remain the existing faction membership, tuition, time-advance, ability-learning and economy transaction flow. This unit does not change it.
- A course definition does not create an active class, schedule a school session, enroll/attend a Character, consume time or money, grant a Character ability/skill, or create a qualification completion receipt.
- Qualification evidence already expects a stable course ID/version/completionReceiptId; the new catalog provides the immutable definition version for a future delivery receipt. Receipt issuance remains separate.
- Profession course arrays remain the profession-authoritative reference list; course IDs must be explicitly present there before a matching definition can be authored.

## Verification

Adds `test:v479-profession-course-catalog` for profession snapshot binding, skill-tree membership, track/career bounds, global content, curriculum references, append-only history, optimistic concurrency, AI lock enforcement, prerequisite-cycle rejection and dependent-retirement protection.


## V479 test fixture hardening

The catalog test now creates and versions its custom Profession Definition in the actual Profession Definition Library before validating course snapshots. This exercises the same authoritative historical-snapshot resolver used in production instead of testing against an unpersisted in-memory profession copy.


## V479 standalone build correction

The V479 test command now explicitly compiles both the Profession Definition Library and the Course Definition Library before running its test. The course library resolves exact historical profession snapshots; it must not rely on the previous CI step having left the profession-library JavaScript in `.test-build`.
