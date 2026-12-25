# PRE-V20.72.0 / PRE-10 — V449 applicant interviewer preference

## Scope

Adds an optional, bounded preference field to the existing player C-layer admission application. It is only descriptive input for the later interviewer-candidate generation stage.

## Behavior

- The preference field appears only after at least one C-layer job opening is selected.
- The applicant may enter up to 1,200 characters describing desired interview experience, department perspective or evaluation focus.
- The optional preference is stored in the existing immutable A/B/C application selection snapshot and shown to the reviewer as an informational note.
- The preference is rejected when no C-layer job is selected, is not a string, exceeds 1,200 characters, or violates the global world-content policy.
- Leaving the field empty preserves the existing application contract and older saved applications remain valid.
- The interface states that preference does not create interviewers, grant eligibility, approve employment or create Character/world facts.

## Compatibility and authority

No A/B/C dimension semantics change. No changes to NPC job search/employer review, legacy direct hire, C-layer hiring, salary, inventory, item ownership, money or relationship systems. This field is untrusted text; later AI generation must validate it again and must not treat it as authority.

## Verification

Extends the existing V429 domain test with positive, overlength, non-C use and global-content-policy cases. The blocking workflow path filter includes all changed files.

## Status

`IMPLEMENTED / BLOCKING_CI_PENDING / PRE10_PARTIAL`.