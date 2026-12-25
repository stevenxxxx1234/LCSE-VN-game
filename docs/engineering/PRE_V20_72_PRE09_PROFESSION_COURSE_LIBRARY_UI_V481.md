# PRE-09/V481 — Profession Course Library Browser Editor

## Unit identity

- Unit: `PRE-09/V481`
- Parent: `14dc3a7f7189be62d2a499e70232462d4ff3e1b3bcb67c04f68fedd67c8d2969`
- Branch: `feature/pre-01-02-technique-progression`

## Delivered

- Adds a browser panel reachable from the existing Profession Definition library for the canonical Profession Course Definition catalog.
- Lists courses with profession/kind/search/retirement filters, immutable version display, JSON-based curriculum editing, create, duplicate and append-only retirement.
- New courses pin the selected Profession Definition ID and exact version, inherit its career track, and default skill curriculum from that profession's existing skill tree.
- The panel refuses to create a course ID that has not first been added to the matching Profession Definition's `courseIds`; this keeps the profession definition authoritative and prevents orphan course templates.
- All writes use the V480 WorldStore command methods; invalid catalog state fails closed.
- The advanced editor exposes curriculum skill-node IDs, qualification and prerequisite-course links, books/tools/facilities, duration, enrollment/instructor capacity, delivery modes, assessment policy and learning objectives.

## Preserved boundaries

- Course Definition is a curriculum blueprint, not an active class or learning transaction.
- The panel does not create enrollment/attendance, advance game time, collect tuition, grant Ability skills, issue Qualification Credentials or create course-completion receipts.
- Existing FactionLearningOffer, `studyFactionOffer`, membership eligibility, tuition ledger and learning-source transactions remain unchanged. Course completion receipt integration is a later unit and must not be inferred from an ordinary faction Ability learning source.

## Verification

Adds `test:v481-profession-course-library-ui`, checking navigation, all key course schema fields, exact profession linkage, the prerequisite/retirement validator, use of authoritative WorldStore commands and the no-direct-delivery boundary.


## V481 fail-closed rendering hardening

The course-library panel now guards the history-count display against a malformed persisted `records` field. Catalog validation continues to disable writes, and the panel no longer risks throwing while rendering the header before it can show the validation error.


## V481 UI contract assertion correction

The contract test now asserts the actual Chinese warning/confirmation strings shown by the component. The production UI already displayed the pre-registration warning and disabled creation unless the ID exists in the selected Profession Definition; only the stale wording in the static assertion was corrected.


## V481 UI assertion alignment

The static UI contract matches the actual Chinese course-ID registration warning and creation gate shown by the component; this corrects test text only, not production behavior.


## V481 assertion wording correction

The contract test checks the exact registration warning strings displayed by the browser component; no production behavior changed.


## V481 atomic bulk creation

The browser editor now exposes the existing domain/WorldStore bulk-create command. A batch is a JSON list of course ID, display name, and optional course kind; the selected course template supplies curriculum fields. Every ID must already be registered in the same Profession Definition, IDs must be unique, and batch size is capped by the domain's 100-definition limit. The entire set is submitted through the existing single authoritative WorldStore command and append-only catalog validation, so partial course creation is not performed. This is definition-library maintenance only; it does not create classes, enroll learners, grant skills, or alter faction learning offers.
