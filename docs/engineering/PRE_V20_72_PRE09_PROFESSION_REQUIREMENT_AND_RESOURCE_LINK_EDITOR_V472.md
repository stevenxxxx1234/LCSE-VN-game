# PRE-09/V472 — Profession Entry Requirements and Resource Links Editor

## Unit identity

- Unit: `PRE-09/V472`
- Parent: `3626b7fec23ba8c8e818d4a3e6410c646e0c32e7faa8a9c04d0acddb4af9ff61`
- Branch: `feature/pre-01-02-technique-progression`

## Delivered

The browser Profession Definition editor now persists the following as part of a new immutable definition version:

- profession qualification ID set and qualification IDs required for entry;
- entry-required profession skill-tree nodes and prerequisite profession-definition IDs;
- minimum aptitude tier and minimum cultivation tier;
- tool, facility, course, book/material and job-profile ID references.

These values are references and entry constraints on a profession definition. They are not themselves qualification records, courses, facilities, tools, job openings, employment contracts, or Character skill awards. The domain validator still rejects malformed/duplicate identifiers, invalid thresholds, dangling local skill-node references, and entry qualifications not contained in the profession's qualification list.

## Compatibility and safety

- Existing gender eligibility remains a protected definition field and is displayed read-only here; the UI does not let a normal metadata edit accidentally desynchronize female-only labels, flags and admission requirements.
- Profession career grades and Ability skill tiers remain distinct.
- All edits go through the existing versioned WorldStore profession-definition update command and SaveBundle validation.
- Removing a skill node also removes its entry-required pointer and prerequisite edges from the draft; the resulting graph is then revalidated before commit.
- No live qualification is issued, no course is enrolled, no work facility is granted, no job is created, and no existing hiring or relationship system is modified.

## Verification

- Adds `test:v472-profession-requirement-and-resource-editor` in the PRE-09 CI sequence.
- Checks the editor's update payload and controls for qualifications, prerequisite IDs, thresholds, skill-node references and the tool/facility/course/book/job reference sets.
- The feature workflow retains strict TypeScript, production build and the preceding V467–V471 checks.


## V472 test-boundary repair

The prior combined verification exposed that V472 qualification/resource assertions had been appended to the V471 skill-tree test file, and that the V472 test expected a `const` declaration while the actual pure parser is a function declaration. The test responsibilities are now separated: V471 tests only skill-tree editing; V472 owns qualification/resource editing and asserts the actual parser declaration. Runtime parsing semantics are unchanged.
