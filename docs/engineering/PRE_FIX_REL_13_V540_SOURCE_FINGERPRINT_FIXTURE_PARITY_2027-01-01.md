# PRE-FIX-REL-13 — V540 interview fixture source-fingerprint parity

- Date: 2027-01-01
- Scope: browser fixture only; no production service or gameplay code changed.
- Failure: Windows Chromium run #10 / `53152591437` passed the real opening smoke, V547 faction panel check, V537 dual-cultivation dialog check and V539 production cruise/IndexedDB rollback. It then reached the real V540 salary-acceptance panel but the production service rejected the fixture with `PLAYER_JOB_INTERVIEW_SALARY_ACCEPTANCE_SOURCE_STALE`.
- Root cause: `resolvePlayerInterviewSource` fingerprints `customProfessionRequest: customRequest || null` for both ordinary and custom-profession applications. The legacy V540 ordinary-job browser fixture omitted that explicit null field from its fingerprint input, so its seeded fingerprint could never equal the production projection.
- Correction: the fixture now includes `customProfessionRequest: liveApplication.selection.customProfessionRequest || null`, matching the exact production fingerprint projection for ordinary and custom requests.
- Protected behavior: interview result/decision, salary quote, applicant acceptance, C-layer approval, hire, world-time and relationship semantics are unchanged.
- Validation: fresh Linux and Windows acceptance workflows are triggered by this test-only correction; do not treat earlier Windows runs as accepted.
