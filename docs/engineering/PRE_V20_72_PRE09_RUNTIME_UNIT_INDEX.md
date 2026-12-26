# PRE-09 Runtime Unit Index

This index tracks candidate-side runtime enforcement separately from PRE-09 definition and resource metadata catalogs. It complements `PRE_V20_72_PRE09_RESOURCE_UNITS_RES01_RES05_INDEX.md`; neither index claims PRE-09 or full pre-stage acceptance.

| Unit | Scope | Code / test | Status |
|---|---|---|---|
| PRE-09/V492 | Exact active Job Profile applicant eligibility across NPC discovery, NPC application pre-write, and authoritative C-layer hire preflight | `domain/professionJobProfileCandidateEligibility.ts`; `tests/v492-profession-job-profile-candidate-eligibility.test.mjs`; workflow `test:v492-profession-job-profile-candidate-eligibility` | Implemented; V492-R1/R3 fixture contracts repaired; Run #1060 full CI 142/142 success |

| PRE-09/V492-R1 | Correct missing-candidate test setup and add direct no-profile-library UNKNOWN contract assertion | `tests/v492-profession-job-profile-candidate-eligibility.test.mjs`; V492 report | Test-only repair; runtime gate unchanged |

| PRE-09/V492-R3 | Replace the obsolete C-layer hire source assertion with the current guarded `latestProfileEligibility` preflight and pinned-contract assertions | `tests/v492-profession-job-profile-candidate-eligibility.test.mjs`; V492 report | Test-only compatibility repair; runtime gate unchanged; Run #1028 full CI 140/140 success |

| PRE-09/V493 | Character-owned versioned qualification credential ledger, append/revoke, validation, and protected CharacterStore persistence | `domain/professionQualificationCharacterLedger.ts`; `domain/v493ModelExtensions.ts`; `tests/v493-character-profession-credential-ledger.test.mjs` | Implemented; Run #1028 full CI 140/140 success; issuer/assessment transaction intentionally not included |

| PRE-09/V511 | Profession Course eligibility tri-state, exact-version completion receipt and protected Character-owned append-only ledger | `domain/professionCourseCompletionLedger.ts`; `domain/v511ModelExtensions.ts`; `tests/v511-profession-course-completion-ledger.test.mjs`; V511 report | Implemented as evidence contract/ledger; Run #1060 step 113 and full CI 142/142 success; authoritative offering/session rules are V512, while world persistence and trusted issuer remain open |

| PRE-09/V512 | Profession Course Offering/Session domain runtime: opening, capacity, enrollment/withdrawal, schedule, attendance, assessment, completion and V511 receipt construction | `domain/professionCourseOfferingRuntime.ts`; `tests/v512-profession-course-offering-runtime.test.mjs`; V512 report | Implemented as pure domain runtime; Run #1060 step 114 and full CI 142/142 success. Does not yet provide authoritative WorldStore persistence, SaveBundle/Undo, trusted Character/instructor authorization, resource evidence materialization, cross-store receipt issuance, NPC scheduling or browser UI |

| PRE-09/V493-R1 | Reject malformed non-array persisted credential-ledger payload instead of normalizing it to an empty ledger | `stores/useCharacterStore.ts`; V493 report | Boundary correction; Run #1028 full CI 140/140 success |

| PRE-09/V494 | Apply Character-owned V493 credentials as exact profession entry evidence across NPC discovery, application and final C-layer hire | `domain/professionJobProfileCandidateEligibility.ts`; `tests/v494-profession-qualification-candidate-gate.test.mjs` | Implemented; Run #1028 full CI 140/140 success |

| PRE-09/V494-R1 | Correct default-parameter missing-time fixture and assert exact expiry transition with a single expired credential | `tests/v494-profession-qualification-candidate-gate.test.mjs`; V494 report | Test-only repair; Run #1028 full CI 140/140 success |

| PRE-09/V494-R3 | Make the custom Profession Definition fixture use canonical player-authored catalog provenance instead of inheriting the system-seed provenance while creating it as a manual entry | `tests/v494-profession-qualification-candidate-gate.test.mjs`; V494 report | Test-fixture only; profession-library provenance validation and credential gate unchanged; Run #1028 full CI 140/140 success |

| PRE-09/V495 | Pin exact Job Profile/Profession Definition versions on C-layer employment contracts; enforce exactly-one private-service client at first delivery | `domain/v495ModelExtensions.ts`; `domain/professionPrivateServiceRules.ts`; `tests/v495-profession-private-service-target.test.mjs` | Implemented; Run #1028 full CI 140/140 success |

| PRE-09/V494-R2 | Align shared V492 legacy-candidate reason assertion with the V494 Character credential-ledger UNKNOWN contract | `tests/v492-profession-job-profile-candidate-eligibility.test.mjs`; V494 report | Test-only compatibility repair; Run #1028 full CI 140/140 success |

| PRE-09/V495-R1 | Make the additive Profession model-extension declaration an external module augmentation, as required for relative module merging | `domain/v495ModelExtensions.ts`; V495 report | Type-level repair; Run #1028 full CI 140/140 success |

| PRE-09/V495-R2 | Pass the authoritative `profession.hire` command identity into the guarded new-contract write so exact profile pins can be committed | `services/professionalService.ts`; V495 test/report | Integration-boundary repair; Run #1028 full CI 140/140 success |


| PRE-09/V512-R1 | Correct candidate identity/life-status source, use a real offering in BLOCKED/UNKNOWN tests, and assert Course—Profession version binding | `domain/professionCourseOfferingRuntime.ts`; `tests/v512-profession-course-offering-runtime.test.mjs` | Corrective implementation/test contract; Run #1038 step 114 and full CI 141/141 success |

| PRE-09/V513 | Profession Career Grade Character ledger, exact-version promotion rules, skill/qualification evidence gate, hire grade-1 initialization, Job Profile candidate grade gate, and authoritative promotion command | `domain/professionCareerProgressionRules.ts`; `domain/v513ModelExtensions.ts`; `services/professionCareerProgressionService.ts`; `services/professionalService.ts`; `domain/professionJobProfileCandidateEligibility.ts`; `tests/v513-profession-career-progression.test.mjs`; `tests/v513-profession-career-store-integration.test.mjs`; V513 report | Implemented and full-CI verified; Run #1060 step 115, 142/142. Career grade remains independent of Ability tier, Profession.tier and C-layer organizationPositionTier. Positive minimumServiceHours stays UNKNOWN until a trusted service-hour source exists; legacy contracts and non-employment career start remain open. |

| PRE-09/V514 | Authoritative WorldStore persistence, SaveBundle/Undo/TurnSnapshot integration for V512 course offerings/sessions, and cross-domain receipt issuance using V511/V513 | Planned next bounded unit; must reuse existing V511/V512/V513 rules and not create duplicate catalogs, session engines or career-grade ledgers | Not started; create only after checking current store/save/turn snapshot call graph and reference-closure contracts |
