# PRE-09/V475 — Profession Qualification Definition and Credential Rules

## Unit identity

- Unit: `PRE-09/V475`
- Parent: `b6347517a81b6fab75b800b5c8cf641afd9ab606db86eedbc36e5db663beabe6`
- Branch: `feature/pre-01-02-technique-progression`
- Requirements source: `VN Simulator V20.72.0—V20.80.0 阶段详细内容扩展.docx`, PRE-09 profession-editor requirements (document pp.36–41), and education/qualification flow (pp.155–158).

## Delivered domain contract

1. Introduces versioned `ProfessionQualificationDefinitionV1` records bound to exactly one profession definition. A definition carries qualification kind, career-grade threshold, typed skill proofs, prerequisite qualifications, linked course/book references, required practice hours, an assessment policy, authorized issuer/accreditation policy, validity and renewal policy, lifecycle and provenance.
2. Keeps **profession career grade** and **Ability skill rank** separate. Qualification skill proofs bind a life/cultivation skill subcategory and the actual Ability skill tier; optional career-tier threshold binds to the profession's own 5/12-grade ladder. The validator rejects a life/cultivation track mismatch or a skill reference outside the profession skill tree.
3. Cross-validates qualification references against the profession definition: the qualification itself, prerequisite qualifications, courses and books must be present in the profession's corresponding reference lists. Catalog validation detects duplicate definitions, missing profession/prerequisite references and prerequisite cycles.
4. Defines evidence snapshots for skill facts, course completion receipts, book-study receipts, practice hours and a passed assessment with timestamp, score and distinct reviewers. Course enrollment or a narrative label alone is not a completion receipt.
5. Eligibility evaluation verifies all evidence requirements at the supplied world-hour snapshot, issuer kind and authorization allow-list, accreditation, gender eligibility, profession/qualification active lifecycle and prerequisite credentials. It returns deterministic errors rather than manufacturing missing facts.
6. Pure credential issuance binds Character identity/gender, the independent career-grade snapshot, qualification and profession definition versions, issuer snapshot, evidence snapshot and evidence fingerprint. Duration-based validity derives an exact expiry world-hour; permanent credentials have none. Later Character progression does not silently rewrite the original issuance evidence. Credential status is fail-closed against malformed or fingerprint-tampered evidence; career-grade requirements are checked from a separate career-tier snapshot.
7. Revocation is an explicit versioned fact with actor, timestamp, reason and request ID. Same-request retries are idempotent; a different second revocation is rejected. Expiry is derived from time and does not require mutating the credential record.

## Preserved boundaries

- This unit adds **domain rules only**. It does not yet write credentials to Character/WorldStore, create School/Curriculum/EducationProgram registries, issue a credential from current faction enrollment, or imply that the existing course-student enrollment or course-earned Ability record is a Qualification.
- Existing faction learning offers, tuition transfers, annual study caps, book ownership and book study are not changed. Future education integration must source actual completion/assessment receipts rather than convert an Ability skill or membership evidence projection into a certificate.
- No existing profession contract, hiring, admission, NPC practice, dual-mode/relationship, female-only, prohibited-content or ability-rank behavior is redesigned.
- AI cannot directly issue credentials or mutate any evidence/issuer/assessment fields. Profession text proposals from V474 remain text-only and proposed-only.

## Verification

- Adds `test:v475-profession-qualification-rules` and registers it in the PRE feature workflow.
- Tests cover linked skill/course/book definitions, career-vs-skill ranks, prerequisite graph/cycle checks, evidence gates, issuer accreditation and allow-list, gender gate, credential creation, evidence fingerprint/tamper rejection, expiry, revocation/idempotency, duplicate active credential prevention, and inactive profession rejection.
- This is a domain foundation, not a complete education or qualification runtime. Persistent definitions, Character-owned credential records, School/Course/Curriculum/EducationProgram/Enrollment/Graduation and real exam/assessment transactions remain subsequent units.
