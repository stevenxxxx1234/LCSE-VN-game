# PRE-V20.72.0 Baseline Defect Audit — 2027-01-01

- Immutable baseline source commit: `a5bd44879be467be25ecdf91e20d69b201fad806b712b432cc66a679b0ca9adf` (both `feature/pre-01-02-technique-progression` and `release/pre-v20.72.0-preparatory` refs point here).
- `d6d44b579aa9b3a27b8425ba5623d1a3aff2fbcd6c192e960c1d8fdfb13a7c4e` is the U09 remediation commit, three commits ahead of the immutable baseline; it is not the baseline.
- Baseline artifact: PRE-V20.72.0-preparatory-release-candidate-final, source commit recorded in `release-bundle/BUILD_REPORT.md`.
- Audit source: downloaded candidate `source.zip` (1,797 source files), plus live repository tree and branch API.
- Remediation branch: `audit/pre-v20.72-final-remediation-20270101`.
- Scope: targeted deep audit of user-reported issues; not a claim of line-by-line review of all 1,797 files.

## Verified baseline and immutability

The downloaded release artifact's `BUILD_REPORT.md` identifies source commit `d6d44b579aa9b3a27b8425ba5623d1a3aff2fbcd6c192e960c1d8fdfb13a7c4e`, branch `feature/pre-01-02-technique-progression`, package `20.73.72+4`, and the same immutable R1 archive hash recorded by the repository. The remediation branch was forked from this exact source commit. Neither baseline branch is used for remediation commits.

## Confirmed or refined findings

| Issue ID | Finding | Evidence in baseline source | Audit result |
|---|---|---|---|
| PRE72-001 | Technique effect kinds and effect modes are exposed as raw internal English strings in the authoring dropdowns | `components/TechniqueLibraryPanel.tsx`, editor fields for effect kind/mode | CONFIRMED |
| PRE72-002 | Killing/attack techniques have active AbilityRecords and ordinary combat-slot projection; dual-only abilities are intentionally excluded from combat slots. However, insight authoring did not expose active/passive mode for dual auxiliary/secret-art branches, leaving them state-only by default | `components/CharacterScreen.tsx`, insight UI; `domain/techniqueTemplateRules.ts` allows state/active/passive for dual auxiliary and secret-art | CONFIRMED SUB-DEFECT; U03 corrects dual mode choice |
| PRE72-003 | Technique editor has femaleOnly/dual flags but no dedicated erotic-mode completion route; bulk AI completion is mode-agnostic and only returns text | `components/TechniqueLibraryPanel.tsx`, `services/aiService.ts`, provider prompt methods | CONFIRMED |
| PRE72-004 | AI completion is presented only in the batch JSON panel; there is no per-definition editor completion action | `components/TechniqueLibraryPanel.tsx` | CONFIRMED |
| PRE72-005 | Deterministic numeric profiles exist, but the authoring/AI workflow does not expose a complete, auditable family × subfamily × tier × quality matrix; not all user-requested numerical dimensions are surfaced in the editor | `domain/techniqueRules.ts`, `domain/techniqueTemplateRules.ts`, `components/TechniqueLibraryPanel.tsx` | OPEN — numerical coverage matrix still required |
| PRE72-006 | Opening protagonist bootstrap canonicalizes opening skills only; the global technique library has no generic “grant as initial technique to selected character” UI/service | `domain/initialTechniqueBootstrapRules.ts`, `services/actionHandler.ts`, `components/GameScreen.tsx` | CONFIRMED |
| PRE72-007 | Default faction technique offers are generated as raw legacy `techniqueOffers`; only manually selected entries from the central library get definition references. Deletion is blocked when libraryOffers reference the offer, but no library-offer removal UI/service was found in the faction editor | `domain/factionAcademyRules.ts:createDefaultFactionTechniqueOffers`; `components/FactionOrganizationEditor.tsx:241–245, 703–735`; `services/factionIdentityService.ts:249–258` | CONFIRMED |
| PRE72-008 | Insight registers canonical technique definition and skill but does not issue a corresponding physical technique book to the learner | `services/abilityService.ts:createAbilityThroughInsight` and `executeNpcInsightDuringWorldTick`; no inventory grant in baseline paths | CONFIRMED; U03 corrects |
| PRE72-009 | CharacterScreen already stores/displays each character's own skills; `DualCultivationSceneDialog` already projects eligible learned dual skills per participant. Discoverability and a full multi-participant E2E still need proof; the insight mode gap was confirmed and corrected in U03 | `components/CharacterScreen.tsx`; `components/DualCultivationSceneDialog.tsx` | PARTIAL — do not duplicate the skill store |
| PRE72-010 | Female-only is a profession-definition eligibility flag, not a separate profession entity; creation flow relies on pre-marked templates and does not expose a direct new-definition gender eligibility control | `components/ProfessionDefinitionLibraryPanel.tsx`; `domain/professionDefinitionCatalog.ts` | CONFIRMED UI GAP |
| PRE72-011 | Profession AI completion has no single-definition editor action; the erotic female-profession reference is explicitly blocked from AI suggestion seeds | `components/ProfessionDefinitionLibraryPanel.tsx`; `domain/professionDefinitionAiProposalRules.ts` | CONFIRMED |
| PRE72-012 | Normal unified A/B/C application UI exists, but protagonist-only “破格应聘” is absent | `components/FactionAdmissionPanel.tsx`; `domain/factionAdmissionRules.ts`; repository search for exceptional application path | CONFIRMED SUB-GAP |
| PRE72-013 | A/B/C application, membership records, five-tier membership policy, and five-tier position policy exist. The UI submits through one combined application action; all three organization archetypes still require browser E2E | `components/FactionAdmissionPanel.tsx`; `domain/factionAdmissionLayerRules.ts`; `domain/factionMembershipRules.ts`; `domain/factionPositionRules.ts` | PARTIAL — functional model/UI present, archetype runtime proof pending |
| PRE72-014 | Territorial identity application is available only when a valid territorial authority/issuer is explicitly configured. Territory ownership alone does not automatically confer sovereign issuer authority | `domain/factionAdmissionRules.ts`; `components/FactionAdmissionPanel.tsx` | CONDITIONAL BY DESIGN; test configured and unconfigured cases |
| PRE72-015 | Five-tier aggregate membership and five-tier operational position model exist; employment contracts are separately represented. Three archetype end-to-end proof remains open | `domain/factionMembershipRules.ts`; `domain/factionPositionRules.ts`; `components/FactionOrganizationEditor.tsx` | PARTIAL |
| PRE72-016 | Organization UI still uses parent/child wording and separate branch/subsidiary labels in the relevant organization editor | `components/FactionOrganizationEditor.tsx`; `components/FactionOrganizationOverviewPanel.tsx`; `components/OrganizationAffiliationPanel.tsx` | CONFIRMED |
| PRE72-017 | Timeline panel label remains “角色活动时间线” | `components/CharacterScreen.tsx` | CONFIRMED |
| PRE72-018 | NPC schedule updates can update Character.location and timeline from a valid scheduled destination, but cohort profiles default to “未知国度/未登记” and the timeline panel displays generic unknown-region labels. This is not a missing location-update pipeline; it is an initial fallback/coverage issue | `services/actionHandler.ts:844–949`; `domain/spatialBindingRules.ts`; `services/factionCohortMaterializationService.ts:469–475`; `components/CharacterScreen.tsx` | PARTIAL |
| PRE72-019–021 | Fish Audio timeout baseline was 600/610/620 seconds. U09 changed only Fish to 1700/1710/1720 seconds; OpenAI-compatible timeout remains 120 seconds | `services/speechRequestReliability.ts`; `services/ttsService.ts`; `vite.config.ts` | FIXED_AND_VERIFIED in U09 |

## Important anti-regression clarifications

1. The dual-cultivation round dialog already reads eligible dual-marked abilities from each participating female character's own `skills` collection. Do not create a second character-skill store or a separate relationship authority.
2. Dual-scene active/passive skills must not be assigned to combat hotbar slots. They are selected in the dual-cultivation round dialog. The missing part was the insight effect-mode selector, not a general combat-slot defect.
3. Faction admission has a real unified application panel and a layered admission service. Do not replace it with a second application system; add the protagonist-only exception and test each organization archetype through the existing flow.
4. Territorial issuer/authority must remain explicit. Do not infer sovereign identity authority solely from a faction being geographically located in a territory.
5. NPC schedule location resolution already rejects ambiguous/non-canonical destinations to avoid phantom countries/cities. Do not weaken it; improve valid initial location sourcing and display fallback only.

## Next units

- U01/U02: technique localization, direct editor AI completion, erotic-mode path, numeric family matrix.
- U03: insight book issuance and dual mode selection (code added; targeted tests pass; CI pending).
- U04: canonicalize faction-generated technique definitions; add reference-aware library stock unlisting/removal and safe legacy migration.
- U05: profession editor female-only eligibility and single/batch AI completion, including safe erotic-specific path.
- U06/U07: protagonist-only exceptional application, test and refine three faction archetypes, organization terminology/merged child-category projection.
- U08: activity timeline naming and initial NPC location fallback/source.
- U10: full integration E2E, full PRE traceability and final candidate assembly.

## Release gate

No final candidate is approved by this report. The new branch must pass repository CI typecheck/build, all relevant regression suites, and real production-build browser workflows. No issue may be silently omitted or declared fixed without direct evidence.
