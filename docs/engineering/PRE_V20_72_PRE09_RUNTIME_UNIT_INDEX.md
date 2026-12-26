# PRE-09 Runtime Unit Index

This index tracks candidate-side runtime enforcement separately from PRE-09 definition and resource metadata catalogs. It complements `PRE_V20_72_PRE09_RESOURCE_UNITS_RES01_RES05_INDEX.md`; neither index claims PRE-09 or full pre-stage acceptance.

| Unit | Scope | Code / test | Status |
|---|---|---|---|
| PRE-09/V492 | Exact active Job Profile applicant eligibility across NPC discovery, NPC application pre-write, and authoritative C-layer hire preflight | `domain/professionJobProfileCandidateEligibility.ts`; `tests/v492-profession-job-profile-candidate-eligibility.test.mjs`; workflow `test:v492-profession-job-profile-candidate-eligibility` | Implemented; V492-R1/R3 fixture contracts repaired; Run #1028 full CI 140/140 success |

| PRE-09/V492-R1 | Correct missing-candidate test setup and add direct no-profile-library UNKNOWN contract assertion | `tests/v492-profession-job-profile-candidate-eligibility.test.mjs`; V492 report | Test-only repair; runtime gate unchanged |

| PRE-09/V492-R3 | Replace the obsolete C-layer hire source assertion with the current guarded `latestProfileEligibility` preflight and pinned-contract assertions | `tests/v492-profession-job-profile-candidate-eligibility.test.mjs`; V492 report | Test-only compatibility repair; runtime gate unchanged; Run #1028 full CI 140/140 success |

| PRE-09/V493 | Character-owned versioned qualification credential ledger, append/revoke, validation, and protected CharacterStore persistence | `domain/professionQualificationCharacterLedger.ts`; `domain/v493ModelExtensions.ts`; `tests/v493-character-profession-credential-ledger.test.mjs` | Implemented; Run #1028 full CI 140/140 success; issuer/assessment transaction intentionally not included |

| PRE-09/V511 | Profession Course eligibility tri-state, exact-version completion receipt and protected Character-owned append-only ledger | `domain/professionCourseCompletionLedger.ts`; `domain/v511ModelExtensions.ts`; `tests/v511-profession-course-completion-ledger.test.mjs`; V511 report | Implemented as evidence contract/ledger; Run #1028 V511 step and full CI 140/140 success; authoritative offering/session/attendance issuer runtime remains V512 scope |

| PRE-09/V493-R1 | Reject malformed non-array persisted credential-ledger payload instead of normalizing it to an empty ledger | `stores/useCharacterStore.ts`; V493 report | Boundary correction; Run #1028 full CI 140/140 success |

| PRE-09/V494 | Apply Character-owned V493 credentials as exact profession entry evidence across NPC discovery, application and final C-layer hire | `domain/professionJobProfileCandidateEligibility.ts`; `tests/v494-profession-qualification-candidate-gate.test.mjs` | Implemented; Run #1028 full CI 140/140 success |

| PRE-09/V494-R1 | Correct default-parameter missing-time fixture and assert exact expiry transition with a single expired credential | `tests/v494-profession-qualification-candidate-gate.test.mjs`; V494 report | Test-only repair; Run #1028 full CI 140/140 success |

| PRE-09/V494-R3 | Make the custom Profession Definition fixture use canonical player-authored catalog provenance instead of inheriting the system-seed provenance while creating it as a manual entry | `tests/v494-profession-qualification-candidate-gate.test.mjs`; V494 report | Test-fixture only; profession-library provenance validation and credential gate unchanged; Run #1028 full CI 140/140 success |

| PRE-09/V495 | Pin exact Job Profile/Profession Definition versions on C-layer employment contracts; enforce exactly-one private-service client at first delivery | `domain/v495ModelExtensions.ts`; `domain/professionPrivateServiceRules.ts`; `tests/v495-profession-private-service-target.test.mjs` | Implemented; Run #1028 full CI 140/140 success |

| PRE-09/V494-R2 | Align shared V492 legacy-candidate reason assertion with the V494 Character credential-ledger UNKNOWN contract | `tests/v492-profession-job-profile-candidate-eligibility.test.mjs`; V494 report | Test-only compatibility repair; Run #1028 full CI 140/140 success |

| PRE-09/V495-R1 | Make the additive Profession model-extension declaration an external module augmentation, as required for relative module merging | `domain/v495ModelExtensions.ts`; V495 report | Type-level repair; Run #1028 full CI 140/140 success |

| PRE-09/V495-R2 | Pass the authoritative `profession.hire` command identity into the guarded new-contract write so exact profile pins can be committed | `services/professionalService.ts`; V495 test/report | Integration-boundary repair; Run #1028 full CI 140/140 success |
