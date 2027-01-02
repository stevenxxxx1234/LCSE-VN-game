# PRE-V20.72.0 Final Remediation — Issue Register

- Register ID: PRE72-ISSUE-REGISTER-2027-01-01
- Status: OPEN / source extraction and targeted baseline audit documented; implementation remediation and final acceptance remain in progress
- Immutable baseline commit: `a5bd44879be467be25ecdf91e20d69b201fad806b712b432cc66a679b0ca9adf`
- Baseline release artifact: `18346225894` (PRE-V20.72.0-preparatory-release-candidate-final)
- New remediation branch: `audit/pre-v20.72-final-remediation-20270101`
- Branch origin: immutable baseline commit above
- Scope: PRE-V20.72.0 preparatory stage only. This register is not acceptance of the candidate and does not imply the reported issues are already reproduced.
- Source requirement: Library document “VN Simulator V20.72.0—V20.80.0 阶段详细内容扩展.docx”, PRE section pages 17–48 (printed page labels 17–48), with project-wide constraints from pages 1–16 and appendices.
- Evidence discipline: `REPORTED_UNVERIFIED` is reserved for issues not yet reproduced. Confirmed baseline defects, partial implementations, conditional-by-design rules, targeted fixes and open E2E gates are distinguished per row. A code finding or unit test alone does not prove a complete playable workflow.

## Immutable baseline and change policy

1. Do not move, rewrite, force-push, amend, or commit to either baseline branch or baseline commit.
2. All audit, repair, tests, reports and candidate releases must be committed to this remediation branch or descendants of it.
3. Preserve the baseline source package byte-for-byte as the parent source history. New code is additive or corrective only on the remediation branch.
4. Do not make speculative refactors of stable gameplay. First reconstruct the existing feature's intent and call chain, reproduce the defect, add a failing regression test, then make the smallest compatible repair.
5. Do not change shared character identity, shared authoritative relationship graph, dual-mode entrance semantics, or content prohibitions except to close a demonstrated defect without relaxing any rule.
6. PRE-stage work must be fully playable, not an empty interface, schema-only implementation, mock-only acceptance, or an unconnected collection of data structures.
7. Each engineering unit must have a unique ID, one authoritative owner/module, declared dependencies, UI/runtime/persistence boundaries, tests, and explicit closure evidence. Search existing units before creating another; consolidate duplicates rather than building parallel systems.

## CI blocker history and live acceptance checkpoint (2027-01-01)

- Historical U04 blocker: candidate `e945e1a3b51b5a4c79bf41569e52f20dac9d1a80aa76f22f5b874a0dd200448a` failed run `53077831993` at TypeScript check (`factionTechniqueCatalogRules.ts(403,40)`, implicit-any `city`). PRE-FIX-U04/V556 added the explicit `Country['cities'][number]` callback annotation. This is not the current blocker.
- Subsequent run `53099801969` on `3c635cd0...` passed TypeScript, production build, and the 3,600-day PRE-11 world-tick integration, then failed at the contradictory V241 test assertion (`tests/v241-regression.test.mjs:26`).
- PRE-FIX-REL-09 corrected the test contract only: provider-supplied `isFollowed=true` must be stripped and replaced with the game-owned `isFollowed=false`. No production code or game semantics changed.
- Fresh full acceptance run `53149438606` (run #108) was triggered from test commit `d5384093...`; latest observed state is IN_PROGRESS. TypeScript and production build have passed; full regression suite is still running. U03, dual-mode/archive and browser steps remain pending until the aggregate suite completes.
- Do not infer release acceptance from partial CI success; final acceptance remains OPEN.

## Issue ledger

The ledger began from user reports and has since been partially audited against the immutable baseline source. Status is issue-specific: `CONFIRMED`, `PARTIAL`, `CONDITIONAL_BY_DESIGN`, `FIXED_IN_CODE_AND_TARGETED_TESTS_PASS`, or `OPEN` as recorded per row. A code finding or targeted unit test is not full workflow acceptance. The “requirement” column records the expected behavior to validate against the original design text and the exact source anchors in the extraction matrix.

| ID | Area | Reported symptom / suspected gap | Requirement / expected behavior | Primary investigation targets | Current audit status |
|---|---|---|---|---|---|
| PRE72-001 | Technique library localization | Technique effect kinds/modes previously exposed internal English identifiers in the editor and player-facing projections | All player-facing technique effect-kind and effect-mode labels are Chinese; stable internal enum IDs remain unchanged for imports, saves and runtime | TechniqueLibraryPanel, CharacterScreen skill cards/insight controls, FactionOrganizationEditor technique offers, techniqueLocalization | FIXED_IN_SOURCE — V553 shared labels cover editor dropdowns; V591 component-tree audit of all 49 component TSX files found only three rendering surfaces plus a non-rendering dual-cultivation eligibility reader. V591 regression test now covers editor, character and faction offer labels; aggregate CI pending. |
| PRE72-002 | Technique→skill projection | Non-main techniques (e.g. killing techniques, auxiliary techniques) do not create corresponding skills/skill slots | Skill-bearing techniques create exactly the correct active/passive skill projection; pure-state techniques create no fabricated skill; slot/category semantics match combat/runtime rules | technique rules/progression, ability service, character ability store, UI projections, persistence | CONFIRMED SUB-DEFECT: attack techniques already project to combat abilities; dual-only skills are intentionally excluded from combat hotbar and belong in dual-round picker; dual authoring mode gap handled by U03 |
| PRE72-003 | Female-only / dual-cultivation authoring | Female-only and dual-cultivation flags lack the required “情爱模式完善” route | Female-only is a broad flag; dual-cultivation is a narrower eligible subtype. Eligible female-only main cultivation, auxiliary dual-cultivation, and secret-art dual-cultivation definitions expose the erotic-mode completion path; ordinary female-only combat techniques use the normal/story path | TechniqueLibraryPanel, AI proposal service, prompt dispatch, mode validator, templates/examples | PARTIAL — PRE-FIX-U02/V555 adds deterministic eligibility and per-candidate story/erotic prompt routes. Follow-up V572 normalizes dual=>female-only for single/batch candidates and shows the erotic route when the dual marker alone implies female eligibility. The expanded candidate-lifecycle preflight exposed a contradictory duplicate V555 assertion: female-only main cultivation without a dual marker is intentionally eligible for erotic text completion, while a later assertion still expected rejection. PRE-FIX-REGRESSION-04 corrects the stale assertion only; production female-only/dual-mode semantics are unchanged. Fresh Linux/Windows preflight pending. |
| PRE72-004 | Technique editor AI completion | “AI完善” only bulk-imports definitions and cannot complete a definition directly in the technique editor | Single-item and multi-item template completion both work from the editor; user reviews/edits before authoritative save; no direct AI write to world facts | TechniqueLibraryPanel, technique AI service, template contracts, import pipeline | PARTIAL — PRE-FIX-U02/V555 adds single-item preview-only completion and retains atomic batch import; full browser proof remains pending. |
| PRE72-005 | Technique numeric system | Generated techniques have names/descriptions but incomplete numerical effects | Every technique family has validated configurable/versioned numerical templates, rarity ranges, grade constraints, runtime effect semantics, descriptions and bounded values | technique template examples/rules, numeric matrix, combat/insight integration | PARTIAL — V559 adds exhaustive deterministic coverage across 25 registered family variants × 12 potential tiers × 5 quality tiers (1,500 generated definitions), checks metadata, numeric bounds, monotonic progression and dual-scene no-combat boundaries. Full in-game consumer coverage remains open pending CI. |
| PRE72-006 | Technique bootstrap / grant | Library techniques cannot be granted as initial character techniques | Explicit authorized bootstrap/grant flow assigns selected definitions as initial techniques, preserves ownership/provenance and runtime eligibility, and reads back after save/load | initialTechniqueBootstrapRules, character initialization, item/technique binding, save bundle | PARTIAL — V573 adds a time-zero CharacterScreen selection path and authoritative exact-definition/version grant with female/dual eligibility, `initial_grant` provenance and post-command readback. V592 wires `prestage-initial-technique-bootstrap.mjs` into release CI; it verifies production `world.initialize`, protagonist initial technique and deterministic runtime reset. Full CI and SaveBundle roundtrip result pending. |
| PRE72-007 | Faction technique catalog | Faction-generated inheritance catalog entries are only linked to library, not fully normalized; old entries cannot be deleted after save | Faction-generated technique definitions are complete canonical library entries; faction catalogs reference canonical IDs; edit/delete has reference-aware lifecycle, migration and safe readback; no orphaned or locked entries | faction snapshot technique bundle, faction library, technique library, delete-reference guard, save/load | PARTIAL — V578/V579/V580a integrity and UI controls are committed. V580b SaveBundle test covers a directly seeded single-faction canonical snapshot (not cross-faction UI add/edit/remove). V582 adds real FactionScreen add/edit/version-sync/remove lifecycle browser coverage. Windows story-playable E2E exposed a mount-time race: FactionScreen's additive migration could re-enter and start catalog canonicalization while the first migration commit was active, surfacing the global busy guard. PRE-FIX-U04c serializes the entire migration + canonicalization sequence with a module-level single-flight promise. Windows run `53162883309` no longer showed the busy error after this fix; subsequent E2E evidence showed the picker itself was being closed by a second FactionScreen bug: the outer backdrop called `onClose()` for every bubbled click, including clicks in nested modal siblings. PRE-FIX-U04d changes backdrop closure to `event.target === event.currentTarget`, preserving backdrop dismissal while allowing nested modal interaction. Fresh Windows/Linux story-playable and catalog browser runs, save/load acceptance for edited/removed entries, and full CI remain open. |
| PRE72-008 | Insight learning | Insight is intermittent; learned skill does not reliably create a technique/book item in the character inventory | Insight candidate generation, validation, canonical technique registration, corresponding book/item issuance, inventory persistence and readback form one recoverable transaction | techniqueInsightDefinitionRules, insight service, book catalog/item binding, inventory transaction | PARTIAL — V574 corrects a reproduced NPC world-tick failure: runtime AbilityRecord projections now use the narrow technique-ability reference validator before building a canonical book, rather than the strict full-book snapshot validator. The PRE-11 real-worldtick cruise integration test exposed the mismatch; rerun full CI and save/load/browser readback before closure. |
| PRE72-009 | Female NPC dual-cultivation skills | Female NPC learned dual-cultivation skills have no discoverable character-specific library and cannot be selected per round | Each eligible female NPC has a character-scoped learned dual-cultivation skill projection; in a dual-cultivation round, the player can select skills from each participating NPC; effects target only the male protagonist; female-to-female erotic interaction remains prohibited | character ability projection, dual cultivation scene UI/dispatch/settlement, shared relationship/mode rules | PARTIAL — V537 real dialog UI and V542 two-female-participant dispatch/settlement/archive E2E verify participant-specific IDs and selection payload. V583 adds actual CharacterScreen per-character skill-library visibility/isolation for two eligible women and a male control; V592 wires this browser test into release CI. Full workflow pending. |
| PRE72-010 | Profession catalog taxonomy | Adding a female-only profession appears to mutate the female-profession panel/category itself | Profession definition remains an independent catalog entity; female-only is a gender eligibility attribute/category marker, not a replacement profession or separate mutable profession system | ProfessionDefinitionLibraryPanel, definition catalog/editor, eligibility rules | PARTIAL — V564 adds a new-definition female-only checkbox that changes only the cloned definition's eligibility/class fields; source template, female panel and profession category remain unchanged. V591 browser acceptance now checks clone isolation and female-only count; CI pending. |
| PRE72-011 | Profession AI completion | No one-click completion for ordinary professions or erotic-specific female professions | Profession editor supports ordinary completion and, for eligible female-only erotic professions, a distinct erotic-mode completion route using the correct examples; batch and single-item flows; editable review before activation | ProfessionDefinitionLibraryPanel, definition AI proposal, prompt/mode dispatch, examples | PARTIAL — V563 adds fail-closed story/erotic prompt routes and human-reviewed reference validation; V564 adds single-item and 1–20 batch preview actions. V591 browser acceptance covers ordinary and female-erotic single-item preview, explicit proposed-only import, and multi-template story preview/import; CI pending. Expanded PRE-G15 tests also found V474's stale expectation that AI could clone a world-unique template; PRE-FIX-REGRESSION-05 aligns it with V584's explicit human-review guard. No production uniqueness rule changed. The same V474 test then exposed a stale source guard for an obsolete preview heading; it now asserts the current panel's `AI 职业定义提案生成` header, one-click preview control, preview-only label and no-write status. No production UI changed. Windows candidate-lifecycle preflight then found V563's exact prompt-phrase assertion was too strict: the Gemini prompt used a semantically equivalent `只读文本完善路径` wording. PRE-FIX-REGRESSION-06 now checks read-only semantics without requiring identical phrasing; production prompts remain unchanged. |
| PRE72-012 | Faction membership UI | No clear application path/button, including protagonist-only “破格应聘” | Membership application and employment application remain distinct. Add protagonist-only exceptional application; NPCs must always obey normal eligibility gates | FactionScreen, membership application service, profession admission/employment paths, player identity checks | PARTIAL — V566 adds a service-level protagonist-only guard to all explicit A/B/C applications, makes the C-layer direct application visibly protagonist-only (without bypassing job qualification/interview/funding gates), and adds tests for territorial A/B/C, member-organization B/C, and employment-only bar/venue C-only archetypes. V569 source re-read confirms the seven-round interview/strategy/async scene flow and custom-profession exceptional application are still absent; this remains OPEN beyond the V566 player-only guard. |
| PRE72-013 | A/B/C admission layers | A/B/C admission appears to be a decorative model without runnable application/approval flow | For territorial sovereign factions: territorial resident/citizen identity, faction aggregate membership, and operational employment are distinct, independently applicable layers; valid direct entry into an eligible operational post can establish the other required identities with explicit territorial/nationality choice. Non-territorial member organizations have membership + employment; employment-only entities have only employment | faction admission UI/service, territorial affiliation transaction, membership lifecycle, profession hire | PARTIAL — PRE-FIX-U06D now proves the real UI application, independent A/B/C approvals, salary acceptance, hire/vacancy accounting and readback on Linux + Windows Chromium for territorial government A/B/C, member organization B/C, and employment-only venue C. PRE-FIX-U06E implementation now adds `approveFactionAdmissionDirectEntry` and an additive review-panel action. It nests each selected A/B/C approval in one parent `TurnTransaction`, carries a reviewer ID per dimension, and preserves the existing exact-issuer checks in each nested service. The browser E2E now tests a stale C opening after A/B selection to prove full rollback, then successful government A/B/C and member-organization B/C atomic approval; the employment-only venue remains C-only independent approval. Report: `PRE_FIX_U06E_PRE_R09_DIRECT_ENTRY_ATOMIC_APPROVAL_GAP_2027-01-02.md`. Status: IMPLEMENTED; Linux/Windows CI pending. PRE-R09 remains OPEN until those gates pass. |
| PRE72-014 | Territory eligibility | Cannot apply for territorial identity in factions with territory | Territorial factions expose resident/citizen application and eligibility; initial world affiliation and subsequent application are consistent and persisted | territorial affiliation model/transaction, issuer policy, faction identity, save/readback | CONDITIONAL_BY_DESIGN: territorial application requires an explicitly configured valid issuer/authority; test configured and unconfigured cases. Territory presence alone must not imply sovereign authority. |
| PRE72-015 | Membership tier / employment tier | No real formal member/participant and operational employment layers, especially in a small bar/service organization | Five-tier membership contribution/rank and five-tier operational position rank are distinct; organization-specific naming and criteria are configurable; no fictitious layer for employment-only entities | faction membership policy, position rules, attendance/contribution, organization UI | PARTIAL — PRE-FIX-U06D verifies active membership + employment for territorial government/member organization and no fictitious membership for employment-only venue on Linux + Windows Chromium. PRE-FIX-U06F has now wired V413–V436 (employment/membership separation, five-tier membership policy/advancement/retention, application/departure lifecycle, contribution receipts, five-tier C-position, attendance and professional-service progression) into `npm test` and Windows preflight. Windows acceptance run `53287417254` at SHA `38c673a4...` has now passed all twelve V413–V436 tests and all required Windows Chromium/SaveBundle/U06D E2Es; artifact `18461234178` (SHA-256 `62c92f94021ca1ad4d3bbf7640753b3cbc5ed3dfea5cd3cc7a274135d20c8fe2`). Linux aggregate run `53287417256` remains queued; PRE72-015 stays PARTIAL until Linux aggregate and any remaining browser-level progression evidence pass. |
| PRE72-016 | Organization hierarchy terminology/model | UI uses “父/子组织” wording; branch company/institution and subsidiary are separate overlapping categories | Player-facing terminology uses “上位势力/总势力”, “下属分支”, and one merged “下属公司/机构/势力” category. Sweep all player-facing game UI, prompts and exported summaries for inappropriate parent/child labels; merge overlapping child-entity presentation. Internal schema IDs remain compatible; preserve graph identity, control, ownership/equity, regional hierarchy and legacy saves. | faction organization structure/rules/editor, organization overview, all user-facing localization/search results, serialization and migration | PARTIAL — V567/V581 normalizes editor/overview terminology and exposes exactly one subordinate category while retaining legacy `branch`/`subsidiary` IDs and validation semantics; full prompt/export and remaining-app sweep still open. |
| PRE72-017 | Activity timeline naming | Character activity timeline is inconsistently named | All relevant panels use “人物活动时间线”; retain current timeline data and semantics. The original PRE source p.48 requires structured timeline projections, while the named UI feature is specified after the PRE boundary; classify before claiming it as a PRE blocker. | character panel, activity timeline projection, localization, source page boundary | BASELINE LABEL ISSUE CONFIRMED; full panel label requirement is V20.72+ scope, not a new PRE-R requirement. |
| PRE72-018 | NPC geographic timeline | Non-protagonist NPCs display “未知国度 初始之地” rather than a usable location | Replace misleading wording with “默认人物初始所在地” only when location is genuinely unresolved; each authoritative world tick/activity transition updates and projects the NPC’s actual country/city/region/location when known; do not fabricate a location. PRE p.48 supports bounded timeline/location projections, but full per-interval timeline UI behavior begins in the later roadmap section and must be scope-classified. | NPC activity/world tick, location authority, timeline projection and readback, source page boundary | PARTIAL: valid scheduled destinations already update Character.location and timeline; cohort default/fallback and timeline labels remain imperfect. Full V20.72+ timeline behavior is outside PRE gate. |
| PRE72-019 | Fish Audio client generation timeout | Audio generation client timeout is 600 seconds | Fish Audio-specific generation timeout is 1700 seconds for all relevant generation paths; preserve other providers and retry/cancellation semantics | Fish Audio client/provider adapter, audio service, config | FIXED_AND_VERIFIED — U09, commit report below |
| PRE72-020 | Fish Audio scene generation timeout | Automatic generation after erotic-scene progression and manual regeneration still use 600 seconds | Both automatic and manual Fish Audio generation use 1700 seconds; timeout/failure UI text is synchronized; do not change unrelated scene progression | audioService, scene continuation, manual regenerate, timeout messages | FIXED_AND_VERIFIED — both paths share the same generator; U09 regression suite passes |
| PRE72-021 | Fish Audio proxy timeouts | Upstream proxy timeout and proxy request timeout are not aligned with the longer generation | Fish Audio upstream timeout 1710 seconds and proxy request timeout 1720 seconds; provider-specific only; inspect gateway/server/client timeout layers and avoid shortening any unrelated timeout | Fish Audio proxy/client, server routes, reverse proxy config, tests | FIXED_IN_CODE_AND_TARGETED_TESTS_PASS — U09 Fish-only 1710/1720-second Vite proxy limits; no live upstream latency test performed |
| PRE72-022 | PRE stage completeness | Existing PRE-01…PRE-12 acceptance may not cover all original PRE requirements or runnable integration | Derive a complete atomic requirement matrix from original PRE section (pages 17–48) and cross-map each requirement to code, UI, authoritative execution, persistence, test and runtime evidence. Mark omissions and duplicate/overlapping engineering units. A normalized extraction and canonical one-owner mapping now exist; code-level traceability remains open. | Original design doc; complete extraction matrix; PRE-01…PRE-12 unit reports; current source tree and tests | OPEN — EXTRACTION DOCUMENTED; IMPLEMENTATION TRACEABILITY OPEN |
| PRE72-023 | Full-game playability | Prior candidate's smoke path may be narrower than actual game usage | Validate cold start, new game creation, opening scene, normal round advancement, world advancement, saves/loads, scene archives, and relevant feature paths in production build; mock providers are clearly separated from real-provider acceptance. Existing browser evidence proves startup, world creation, one ordinary scene continuation and selected archive/recovery paths only; it does not prove every gameplay subsystem or every provider works. | app entry, setup, game command, turn orchestration, provider adapters, browser tests, full PRE feature E2E matrix | OPEN — BASELINE SMOKE PASS IS NOT FULL-GAME ACCEPTANCE |
| PRE72-024 | Regression / protected systems | Risk of regressions from prior optimization or new fixes | Differential audit and regression coverage for dual-mode rules, content prohibitions, shared character/relationship authority, combat, cultivation, time progression, archives, save/load and existing stable flows | worldContentPolicy, dual mode validators, authoritative relationship, command/store boundaries, regression suites | OPEN — full aggregate run surfaced a stale V255c static assertion for the newer dual-scene world.advance ID branch; V556 updates the test to assert both the segment-scoped dual-scene ID and unchanged ordinary fallback. V557 corrects the V215 academy fixture to use a truly uninitiated cultivation tier (0) when asserting that category-level cultivation requirements override legacy false metadata. V558 completes the V215 profession-prerequisite ability fixture with a valid secret-art template so the test reaches the intended SkillType gate rather than failing earlier on missing technique metadata. V560 updates the V216 source audit to allow the current world.advance options object (including the segment-scoped dual-cultivation context) while still requiring executeAuthoritativeMutation. V562/V568 correct the approved V20.72.8 types.ts SHA-256 pins in the V216 and V217 source audits to the actual immutable PRE baseline hash (confirmed unchanged from a5bd4487...). V563 updates the V217 shortcut assertion to distinguish ordinary erotic actions (instruction dialog) from the dedicated 双修 action (scene-setup dialog); neither dispatches an action before explicit confirmation. These are test-contract/manifest corrections; full suite still pending. PRE-FIX-REGRESSION-03 replaces the V247 test's runner-specific absolute TypeScript path with the repository-pinned `typescript` dependency and adds V247 to both fast and full acceptance preflights; fresh focused and full aggregate reruns pending. |
| PRE72-025 | Profession AI completion and distinct multi-template generation | Existing AI completion could repeat one selected template; multi-template generation must use distinct sources and preserve each source's independent constraints | Support ordinary single-template one-click/batch completion, female-only ordinary and erotic text routes, and 2–20 distinct-template generation; AI proposes only permitted descriptive fields; source constraints, numeric rules, eligibility and provenance remain locked; preview before explicit proposed-only import; revalidate every source snapshot; reject duplicate source IDs only on multi-template path without breaking same-template batches | PRE-FIX-U05 canonical owner; ProfessionDefinitionLibraryPanel, professionDefinitionAiProposalRules, AI provider adapters and catalog import | PARTIAL — V563/V564 add single/batch story/erotic preview; V584–V585 protect clone uniqueness/provenance, source lifecycle and multi-source version snapshots; V590 adds domain distinct-source enforcement while preserving single-template batch behavior; V591 browser acceptance added, CI pending. The expanded matrix also found V584's stale panel source guard still expected `sourceId: template.id`; the current panel correctly passes `sourceDefinitionId: template.id` and snapshots each source, while the domain builder writes and tests provenance. PRE-FIX-REGRESSION-07 updates the test to the current architecture. The next V585 run also found its same-template batch fixture descriptions were shorter than the domain's minimum valid text length; PRE-FIX-REGRESSION-08 supplies valid-length descriptions while preserving the intended same-template batch allowance. No production validation was relaxed. The V585 UI source guard also contained an obsolete single-template selector expectation; it now checks the current eligible multi-template filter and minimum-two-selection gate. No production UI changed. PRE-G15 remains a separate cross-domain governance gate. |
| PRE-G15 | Inherited AI content-evolution lifecycle governance (source p.17, before PRE heading; not a thirteenth numbered PRE work group) | AI-generated professions, skills, items, techniques and other PRE-scope content must remain proposals until structure/rule validation and authorized approval; AI cannot directly write authoritative facts | Map `PROPOSED → STRUCTURE_VALIDATED → ECONOMY_SIMULATED (when economic fields are involved) → RULE_APPROVED → WORLD_ACTIVATED → ACTIVE → DEPRECATED` onto each existing typed domain lifecycle; descriptive-only AI proposals cannot modify prices, recipes, resource needs, skill effects or eligibility; no universal content entity/store may replace the domain models protected by PRE-G11 | PRE-FIX-U10 cross-unit gate; PRE-FIX-U02/U04/U05 own their respective typed proposal surfaces | PASS FOR CURRENT PRE AI CANDIDATE SURFACES — source-level mapping is documented in `PRE_G15_CANDIDATE_LIFECYCLE_SCOPE_AUDIT_2027-01-02.md`; expanded V203/V247/V394/V507/V510/V555/V474/V516/V563/V564/V584/V585 matrix passed Linux fast preflight `53275146139` (SHA `aacd6a1d...`) and Windows compatibility `53275052181` (SHA `047cafe...`). The test-only corrections are documented in PRE-FIX-REGRESSION-04 through -08; no production AI, dual-mode, uniqueness, provenance, eligibility or content-policy rules were relaxed. Economy simulation is N/A for current PRE text-only candidates because economic fields remain immutable canonical configuration; full world-economy/industry/market simulation remains V20.72+ scope. Overall PRE release remains OPEN pending full aggregate, U03, remaining browser, traceability and package gates. |
| PRE72-026 | Player-only custom profession request, multi-round interview and salary-bounded approval | The protagonist cannot submit an application-scoped custom role when no published C-layer job fits; the existing multi-round interview/salary acceptance flow previously required a real published jobOpeningId | Only the protagonist may propose title/duties/experience/background when no eligible ordinary C job exists; anchor the request to an active repeatable profession definition and explicit existing skill evidence; reuse the existing seven-round interview and salary acceptance; keep all salary quotes inside the referenced fixed range; revalidate ordinary-job absence at submission, interview preparation, salary acceptance and final approval; create the one-off opening and contract only after authorized C approval; NPCs remain on normal gates | PRE-FIX-U06 canonical owner; FactionAdmissionPanel, factionAdmissionRules, factionAdmissionService, factionAdmissionInterviewService, salary acceptance and authoritative hire | PARTIAL — V586/V587 implement request snapshot and salary reference; V588 adds browser flow and corrects custom salary acceptance; V589 adds ordinary-job absence/revalidation at all authoritative gates. V593 closes an authoritative bypass where a protagonist C-layer approval without any playerInterview could skip the mandatory interview/salary resolver and hire at base salary; the service now fails closed and V432 adds rollback/vacancy/contract regression coverage. Full aggregate and dedicated custom-profession browser acceptance pending. PRE-FIX-U06D supplemental ordinary-job archetype UI→A/B/C approval→salary acceptance→hire/readback gate PASSES on Linux runs `53271725206` and integrated fast preflight `53275146139`, plus Windows run `53271725205` (code/test matrix SHA `29feb51ff4688df1bd5f9786515f1f9bbff09f9bc94746a0aaf3eb58701662e2`; integrated latest fast workflow SHA `aacd6a1d493ed4912bddb719a08114f3cfb5c7588439714893d14fa1ab9348a4`). This proves the ordinary published-job path across all three archetypes but does not close this custom-profession-specific issue: the protagonist custom-role request, distinct profession definition reference, live seven-round interview, bounded salary negotiation, approval-only one-off opening and contract path still require the full Linux aggregate and dedicated browser acceptance. The existing V446–V466 interview engine is reused, not rebuilt. Integrated Windows compatibility run `53275052181` (SHA `047cafeaf0382b912248a3208746903b1ca6c1dbce61b0c67a4ac5145ca21d10`) also passed the U06D browser path and full candidate matrix; summary artifact `18456661276` (SHA-256 `1f7d7461ff12802978cca0fac2ccfa34661686ee3a61efcb27f6d9d37d3bc963`). This remains supplemental ordinary-job evidence, not custom-profession closure. |



## User-reported issue coverage and scope map

This table ensures the user's complete reported list remains traceable. It is a navigation/coverage layer, not a second implementation backlog.

| User report group | Register IDs / requirement IDs | Primary owner | Source/scope classification |
|---|---|---|---|
| 1.1–1.6 Unified technique library: Chinese effect labels, skill projections, female/dual authoring routes, direct editor AI completion, numerical completeness, initial grant, faction canonicalization/deletion | PRE72-001–007; PRE-R01–R05 | U01, U02, U04 | PRE source pp.18–30 |
| 2 Insight learning, book issuance, each female NPC's own dual skill collection and per-round selection | PRE72-008/009; PRE-R05/R06 | U03 | PRE source pp.25–33; U03 book/mode fix is already committed, E2E still pending |
| 3 Profession definition taxonomy and ordinary/erotic one-click completion | PRE72-010/011; PRE-R12 | U05 | PRE source pp.37–41 |
| 4.1–4.2 Faction application, protagonist-only exceptional application, A/B/C layers, territorial identity, member/employment tiers and bar/company archetype | PRE72-012–015; PRE-R08–R10/PRE-R13 | U06 | PRE source pp.34–36 and 42–47; reuse PRE-06/07/10 services |
| 4.3 Hierarchy wording and merged “下属公司/机构/势力” category | PRE72-016; PRE-R11 | U07 | PRE source pp.36–37 |
| 4.4 Faction descriptions/facilities/members disconnected from scene generation | CROSS-STAGE-001 | U08 | Not in PRE pp.17–48; later-stage or existing baseline regression classification required |
| 5.1 Timeline naming and NPC location fallback | PRE72-017/018 | U08 | Timeline UI requirement begins after PRE p.48; only existing projection regressions may be PRE fixes |
| 5.2 First-appearance NPC gender, role/scene/relationship consistency, female-specific fuller introduction | CROSS-STAGE-002 | U08 | Not in PRE pp.17–48; preserve current gender generation and character materialization rules |
| 5.3 Female NPC generation exemplar checkbox and strict gender isolation | CROSS-STAGE-003 | U08 | Not in PRE pp.17–48; new feature request requiring separate scope and prompt-isolation audit |
| 6 Fish Audio client/automatic/manual/proxy timeouts and timeout text | PRE72-019–021 | U09 | Supplemental explicit user requirement, not present in PRE source pp.17–48; Fish-only 1700/1710/1720 seconds |
| 7 Unreported fine-grained defects / full runnable PRE / no regressions | PRE72-022–024; PRE-G01–G15; PRE-R01–R15 | U10 | Full source/traceability/integration/release gate; no “all clear” inferred from a narrow smoke test |

## Cross-stage issues reported by the player — deliberately outside the PRE source matrix

These are retained for future engineering and must not be silently folded into PRE-R01—PRE-R15 unless the original pages 17–48 or an existing PRE contract explicitly requires them. The PRE source extraction ends at printed page 48; page 49 begins V20.72.0 proper. They are tracked now so they cannot be lost, but they require their own source-scope and call-chain audit before implementation.

| ID | Area | Reported symptom / required behavior | Scope classification | Current audit status |
|---|---|---|---|---|
| CROSS-STAGE-001 | Faction-to-scene context continuity | Faction descriptions, facilities/venues, members and a character's faction/location must be supplied as grounded context when generating a scene at or involving that faction. Scene text must not contradict the actual venue facilities, faction identity, current participants, role or relationships. Narrative must remain presentation; it cannot create authoritative facilities, membership or location facts. | Likely V20.72+ world/NPC/social context integration or an existing baseline regression; compare the original later-stage sections before assigning a PRE unit. | REPORTED_UNVERIFIED |
| CROSS-STAGE-002 | First-appearance NPC coherence and gender presentation | Newly generated NPCs must match the scene setting, described role, known relationships and surrounding text. Every first appearance must identify gender. Female NPCs receive a fuller, coherent introduction; male NPCs receive the requested gender identification without applying the female-description workflow. **The user explicitly reports that current gender assignment is working; treat gender identification as a protected behavior, not a defect to rewrite.** Audit only scene/role/relationship consistency and the female-vs-male description workflow. Preserve the existing character creation and scene flow. | Later-stage NPC generation / scene-context behavior unless a specific PRE baseline contract is found. | REPORTED_UNVERIFIED |
| CROSS-STAGE-003 | Female NPC generation exemplars | Add a generation-example checkbox only to female NPC character panels. Selected female character profiles may guide variety, descriptive richness and formatting for newly generated female NPCs only. The protagonist and every non-female character must never show this control; non-female NPC generation must never receive female examples. Examples are references, not templates to copy verbatim. | Later-stage NPC generation / prompt-context feature; not one of the explicit PRE pages 17–48 requirements. | REPORTED_UNVERIFIED |

These cross-stage items are not permission to modify dual-mode rules, character identity, relationship authority or content policy. Any later implementation must preserve those invariants and prove that example context is filtered by character gender and generation target before prompt construction.

## Engineering-unit register and dependency ownership

The following is the canonical unit ownership map and must match Section D of `PRE_V20_72_PREPARATORY_REQUIREMENTS_COMPLETE_EXTRACTION_2027-01-01.md`. A unit may depend on another unit but must not be assigned a conflicting primary scope in another document.

| Unit ID | Owner / bounded responsibility | Depends on / requirement scope | Closure evidence |
|---|---|---|---|
| PRE-FIX-U01 | Technique taxonomy/schema, Chinese labels, numeric family templates, progression and skill/state projection | PRE-01/PRE-02; PRE-R01–R03 | Family × grade × quality matrix; formulas; UI labels; skills/state runtime and persistence |
| PRE-FIX-U02 | Technique editor, single/batch AI completion, female-only/dual mode paths and examples | PRE-03; PRE-R04/R05; U01 | Editable candidate E2E; mode/mark/category tests; content policy |
| PRE-FIX-U03 | Technique bootstrap/grant, insight book issuance, per-character dual skills and round selection | U01/U02; PRE-R06 and insight generation handoff | Inventory and definition readback; multi-participant dual-round browser E2E |
| PRE-FIX-U04 | Faction-generated technique canonicalization, edit/delete/unlist and legacy migration | U01/U02; PRE-R04 faction-generation handoff | Canonical references; referential integrity; legacy save/browser roundtrip |
| PRE-FIX-U05 | Profession library/editor, gender eligibility, ordinary/erotic single/batch completion and complete profession links | PRE-09; PRE-R12 | Definition/skill/qualification/course/book/facility linkage; editor E2E |
| PRE-FIX-U06 | Faction admission/membership/employment, territorial identity, protagonist-only exceptional application and interview/hire integration | PRE-06/PRE-07/PRE-10; PRE-R08–R10/R13 | Three archetype E2E; NPC normal-gate proof; interview and authoritative hire readback |
| PRE-FIX-U07 | Organization hierarchy, merged child-entity presentation, labels and legacy compatibility | PRE-08; PRE-R11 | UI terminology sweep; control/equity/branch graph and migration tests |
| PRE-FIX-U08 | Cross-stage faction/scene context, first-appearance NPC consistency, female-only exemplar filtering and timeline/location scope classification | CROSS-STAGE-001–003; PRE72-017/018 | Prompt-context grounding and gender isolation; classify out-of-PRE work explicitly |
| PRE-FIX-U09 | Fish Audio-specific 1700/1710/1720-second timeout alignment and diagnostics | Supplemental user requirement; PRE72-019–021 | Fish-only timeout tests and other-provider non-regression; no live upstream claim |
| PRE-FIX-U10 | Cross-unit integration, PRE-R01–R15 traceability, playable acceptance and final bundle | U01–U07; PRE-G01–G15 and all PRE-R | Full browser/production tests, protected-system regressions, persistence/recovery, source/artifact manifest |

**Reuse without rebuilding:** PRE-05 is the existing primary owner for PRE-R07; PRE-06 for PRE-R08; PRE-07 for the foundational identity graph in PRE-R09; PRE-11 for PRE-R14; PRE-12 for PRE-R15. Only a reproduced integration defect may reopen those boundaries. U08 and U09 are separately scoped; they are not hidden additional PRE-R requirements.

## Mandatory completion criteria

- Every issue must be marked `FIXED_AND_VERIFIED`, `NOT_REPRODUCED_WITH_EVIDENCE`, or `DEFERRED_WITH_EXPLICIT_SCOPE_REASON`; no issue may disappear from the register.
- Every original PRE requirement must map to exactly one primary engineering owner, with explicit shared dependencies where necessary; duplicated or conflicting ownership must be resolved.
- Each closed unit must include implementation (or a proven existing implementation), automated regression tests, UI/runtime proof, persistence/readback proof where applicable, and a concise report.
- AI may propose names, descriptions, and candidate definitions; authoritative effects, numeric rules, eligibility, world facts and save mutations must be validated and executed through existing domain authority.
- All user-facing labels are Chinese. Stable persisted IDs and internal English enum values may remain unchanged if compatibility requires it.
- Every V20.72.0-stage-before preparatory project must be fully runnable, not a leaky decorative scaffold. Later V20.72.0–V20.80.0 content richness must be built on an operational foundation, not on a broken framework.
- No claim of “zero bugs” without a defined test surface. Delivery means no known blocking defects within declared PRE scope, complete traceability, reproducible build, and recorded residual non-blocking limitations.

## Current checkpoint

- The baseline branch heads were independently checked against GitHub API at task start: both `feature/pre-01-02-technique-progression` and `release/pre-v20.72.0-preparatory` pointed to the immutable baseline commit above.
- Repository `pushed_at` snapshot immediately before the final documentation-checkpoint commit: `2026-12-31T21:55:15Z`.
- The embedded prior code SHA is intentionally not treated as the live remediation HEAD. On every resumption, fetch the current GitHub API ref for `audit/pre-v20.72-final-remediation-20270101`; the ref is the authoritative continuation point.
- The immutable PRE baseline remains `a5bd44879be467be25ecdf91e20d69b201fad806b712b432cc66a679b0ca9adf`; both protected baseline refs still point to it. The U09 commit `d6d44b579aa9b3a27b8425ba5623d1a3aff2fbcd6c192e960c1d8fdfb13a7c4e` and U03 commit `8f897389...` are remediation descendants, not baseline identities.
- This document and the extraction matrix have now been audited against the original source pages 17–48. The new addendum records omitted cross-stage reports, scope boundaries, and the historical PRE-01…PRE-12 crosswalk.
- This audit/documentation turn made no code changes. The documentation-only audit produced six documentation commits after the code checkpoint; GitHub compare confirms exactly six documentation files changed and no production/test/config code changed. The next requested “继续推进” is the gate for resuming implementation; continue from this branch HEAD and do not repeat closed U03/U09 work.


### U03 implementation checkpoint — insight book issuance and dual skill mode (not yet unit-closed; 2027-01-01)

- Confirmed baseline defect: insight registered a canonical technique definition and learned AbilityRecord but did not create a matching physical technique book in the learner's own inventory.
- Implementation commit: `8f897389a6f2103cdb6346ebeac86345f7f0bca7c99fbe2ae4b2bdb3dbccd86c` (parent is U09 commit `d6d44b5...`). Added a domain ownership plan and an item-transaction service operation to grant a newly-created book to the protagonist or an NPC; it validates stable character identity, life status, duplicate ownership and exact readback.
- Both direct protagonist/player insight and NPC world-tick insight now issue one free physical book for the exact canonical definition/version inside the parent authoritative transaction. The generated book carries an explicit insight provenance record and a stable instance ID, and is delivered to that character's personal container.
- Female NPC insight now exposes a mode selector for auxiliary dual-cultivation and dual secret-art branches: state, active (selectable per dual-cultivation round), or passive. The main dual-marked cultivation method remains state-only as required. Male characters and the protagonist do not receive the selector.
- Tests: `npm run test:v552-insight-technique-book-issuance` PASS; `npm run test:v397-insight-technique-library` PASS; `npm run test:v398-book-technique-library` PASS.
- **Unit status remains OPEN:** full application typecheck/CI and multi-participant browser E2E/readback are pending. Targeted test PASS is not full unit closure. The next code turn should not repeat the already committed U03 patch; it should first run the pending gates and repair only reproduced integration defects.

### U09 implementation/targeted-verification evidence — Fish Audio provider-specific timeout alignment (2027-01-01)

- Baseline defect reproduced from source: client deadline `600_000 ms`; Fish Vite proxy `proxyTimeout: 610_000 ms`, `timeout: 620_000 ms`; timeout diagnostic stated 600 seconds.
- Remediation commit: `d6d44b579aa9b3a27b8425ba5623d1a3aff2fbcd6c192e960c1d8fdfb13a7c4e` (parent `d70412e...`, whose production source matches the frozen `a5bd...` checkpoint). Fish Audio client deadline is now `1_700_000 ms` (1700 seconds); upstream proxy timeout is `1_710_000 ms` (1710 seconds); proxy request timeout is `1_720_000 ms` (1720 seconds).
- Automatic post-commit erotic-segment generation and manual regeneration both call the same `generateSpeech` → `generateSpeechFromRequest` path, so both inherit the Fish-only 1700-second deadline. The AbortController remains active through complete response-body consumption.
- OpenAI-compatible providers remain at their existing 120-second timeout. Fish retry count, serial queue, request format, scene progression, saved provider configuration and other provider behavior are unchanged.
- Automated verification: `npm run test:speech-config` PASS (speech preferences, provider adapter, generation status, source guards, Fish proxy transport, request timeout/retry queue and manual regeneration tests).
- No live Fish Audio account request was sent; provider credentials are not part of this test and real upstream latency remains an external-service condition.


## Live documentation checkpoint — 2027-01-01T22:08:52Z API snapshot

- GitHub repository API `pushed_at`: `2026-12-31T22:08:52Z`.
- Remediation branch `audit/pre-v20.72-final-remediation-20270101` HEAD at this snapshot: `6761a8a8816238bf13ab046aaaa35f0f5e262858ba6c897acbfefd4ef81650d6`.
- Both protected baseline refs, `feature/pre-01-02-technique-progression` and `release/pre-v20.72.0-preparatory`, still point to `a5bd44879be467be25ecdf91e20d69b201fad806b712b432cc66a679b0ca9adf`.
- Frozen artifact `18346225894` was created by run `53003913026`; the artifact metadata `workflow_run.head_sha` is `a5bd4487...`, not the later U09/U03 remediation commits.
- This checkpoint records the state before the subsequent documentation-only commits in this audit turn. Always query the GitHub API again on resumption; never use this embedded SHA or timestamp as a live fact.

| CROSS-STAGE-004 | Release metadata | VERSION and APP_VERSION remained at 20.73.72.1 while package.json declared 20.73.72+4 | The app-visible release identity, VERSION file and package version must match exactly | VERSION, domain/version.ts, package.json, V220 release-identity test | FIXED — V571 aligns VERSION and APP_VERSION to the immutable package.json release version 20.73.72+4; package.json is unchanged. |


## 2027-01-01 release verification follow-up

- PRE-FIX-REL-01 corrects a false-negative release-version assertion in `tests/v220-p1-write-boundary.test.mjs`: literal `+` in semver had been interpreted as a regex quantifier. The application and package versions matched; the test expression did not.
- Previous CI run `53057792567`: typecheck and production build passed; aggregate tests stopped at this harness assertion, so later dedicated U03/dual-mode/browser jobs were skipped. Rerun full pipeline after this harness-only fix. No release acceptance is implied.


## 2027-01-01 async mutation audit correction

- PRE-FIX-REL-02 updates the stale `test:v221-await-context` source scanner. The immutable baseline already exposes `GameCommandExecutor.executeAsync`, and `executeAuthoritativeMutation` routes handlers through it; the executor awaits the mutation before advancing worldVersion and journaling commit. The old scanner incorrectly rejected every async `mutate` callback and every awaited async store write, so it reported 37 false positives on unchanged baseline code.
- The corrected scanner preserves the real invariants: `await`/`for await` must be inside async functions; asynchronous store writes inside `mutate` must be awaited or directly returned from an async callback; synchronous mutation callbacks cannot contain asynchronous store writes.
- No production game code or gameplay semantics were changed. The full regression suite must be rerun to discover subsequent genuine failures.


## 2027-01-01 technique AI route test correction

- PRE-FIX-U02/V555 regression assertions now check the provider prompt's actual route wording (`story 为剧情互动普通描述`, `erotic 为情爱交互描述`) and its actual numeric non-authority guard (`绝不改变数值`). The previous assertions expected wording that the prompts did not use.
- The aggregate `npm test` command now invokes V394/V404/V555 once each; the prior script accidentally repeated this trio, creating duplicate work and extending CI time without adding coverage.
- This corrects test expectations and duplicate invocation only; implementation behavior is unchanged. The targeted suite and full CI must pass before U02 closure.


## 2027-01-01 V555 dual-marker normalization follow-up

- V572 closes a discovered authoring edge case: the canonical template already treats `dualCultivation=true` as requiring both `femaleOnly=true` and `femaleNpcOnly=true`, but the AI completion preview could still carry an unchecked female-only flag when only the dual marker/subcategory implied dual cultivation. That made a valid dual candidate appear without its erotic route and could fail authoritative import validation.
- Single and batch previews now derive female-only from the dual marker deterministically; the erotic action is shown when the selected dual branch implies female eligibility; matching dual-cultivation examples are supplied regardless of whether the text route is story or erotic. The canonical save/import validation remains authoritative.
- Added source regression assertions. Full CI/browser validation remains open.


## 2027-01-01 V226 world.advance source guard correction

- PRE-FIX-REL-03 corrects a brittle static assertion in `tests/v226-p1ab-source-guards.test.mjs`. The production `advanceTimeAndWorld` implementation is unchanged from the immutable PRE baseline and still awaits `advanceTimeAndWorldCore` in `beforeExecute` before the synchronous command result projection. The test incorrectly required the entire handler on one physical line and omitted the existing third options argument.
- The corrected assertion accepts formatting and the current `emitNarrativeWorldEvents` options object while preserving the important ordering invariant: world tick execution is awaited in `beforeExecute`, then the command's `mutate` result is committed.
- No production source was changed. This is a regression-harness correction only.


## 2027-01-01 V226 regex literal correction

- The first PRE-FIX-REL-03 commit over-escaped backslashes in the JavaScript regex literal, so the test searched for literal `\\s` instead of whitespace. PRE-FIX-REL-04 corrects the regex source to use single escapes; the expression was separately checked against the current `actionHandler.ts` source. No production code changed.


## 2027-01-01 V232 character-policy source guard correction

- PRE-FIX-REL-05 corrects an obsolete source assertion in `tests/v232-character-policy-source-guards.test.mjs`. The immutable baseline `stores/useCharacterStore.ts` already initializes new characters with `existingCharacter ? existingCharacter.preventDeath === true : false`, and independently preserves `protagonistExclusive` only for an existing character. The old assertion incorrectly referred to a nonexistent `existing.characterId` variable.
- The updated guard verifies both no-protection defaults for new AI characters and preservation of existing user-owned flags, plus the final sanitizer's protected-death and female-only protagonist-exclusive projection. No production source changed.


## 2027-01-01 V574 insight book reference-validation correction

- Full regression reached `test:pre11-real-worldtick-cruise` after all preceding source guards passed. The one-year cruise failed during NPC insight with `TECHNIQUE_DEFINITION_REFERENCE_SNAPSHOT_MISMATCH:elementalAffinity` while issuing the physical technique book.
- Root cause: `ensureInsightTechniqueBook` passed a runtime `AbilityRecord` to `resolveAndValidateTechniqueDefinitionReference`, which is the strict full-snapshot validator for canonical book snapshots. Runtime ability records intentionally have a different effect projection and normalize optional metadata differently; the repository already provides `resolveAndValidateTechniqueAbilityReference` for this exact boundary.
- V574 switches the resolver for the runtime AbilityRecord to the narrow ability-reference validator, then still builds the issued book from the exact canonical library definition/version via `buildTechniqueDefinitionBook`. Book snapshots continue using the strict full-snapshot validator.
- Added a V552 source regression assertion. No change to progression values, skill eligibility, book ownership, dual-mode behavior or scene progression.


## 2027-01-01 V573 exact-definition lookup correction

- Follow-up review found the first V573 service draft used `resolveAndValidateTechniqueDefinitionReference` with only `{definitionId, definitionVersion}`. That validator intentionally requires a full book snapshot, so an ID-only lookup would reject a valid canonical definition. The grant service now resolves exactly one matching library row by ID/version and runs `validateTechniqueDefinitionRecord` plus active-status checks both before and inside the authoritative mutation. The final learned AbilityRecord still uses `resolveAndValidateTechniqueAbilityReference`.
- This keeps the exact-version and no-stale-write guarantees without misusing the full snapshot validator.


## 2027-01-01 V573 initial technique grant regression test

- Added `test:v573-initial-technique-grant` to the aggregate regression suite. It verifies `initial_grant` provenance survives canonical normalization, unknown source kinds remain rejected, exact definition/version resolution is repeated inside the authoritative command, the time-zero gate is enforced, canonical book/ability builders are reused, female/dual eligibility is checked, and the selected character UI is connected to the existing TechniqueLibraryPanel.
- This is a targeted source/contract suite; browser interaction and SaveBundle roundtrip remain separate required acceptance evidence.


## 2027-01-01 PRE-11 integration harness inventory-store correction

- After V574 removed the actual NPC insight reference-validation defect, the PRE-11 one-year cruise advanced to the canonical book issuance path and exposed a test-harness error: `useInventoryStore.setState` was not implemented in the integration mocks, while the real `itemTransactionService.applyPlan` correctly commits through Zustand `setState` for global, character and system inventory containers.
- PRE-FIX-REL-06 adds faithful mock setters for all three inventory stores. This is test infrastructure only; production item transaction code is unchanged. The full cruise must rerun to prove actual insight/book issuance and save/readback.


## 2027-01-01 V573 immutable snapshot revalidation hardening

- Commit-time initial-grant validation now compares the complete preflight `TechniqueDefinitionRecord` snapshot against the current library row with `resolveAndValidateTechniqueDefinitionReference(currentRows, definition)`. The first draft only rechecked ID/version and record validity; the full snapshot comparison additionally prevents a same-version metadata mutation between UI selection and commit.
- This is the intended use of the strict snapshot validator (unlike the runtime AbilityRecord path corrected in V574). The runtime skill still uses `resolveAndValidateTechniqueAbilityReference` after readback.


## 2027-01-01 V575 main-heart erotic route semantics correction

- Source-document cross-check (PRE page 22) confirms that female-only main cultivation has an erotic-description completion route; the route itself does not necessarily imply the dual-cultivation gameplay marker. Auxiliary and secret-art erotic branches remain specifically dual-cultivation branches. Page 25 separately states that female NPC insight-created main cultivation receives the dual marker; that insight-generation rule must not be generalized to every manually authored female-only main-heart definition.
- V575 removes the erroneous requirement that every erotic-route candidate have `dualCultivation=true`. It still requires the marker for auxiliary dual and secret-art dual branches. Single and batch text completion now preserve the user's existing main-heart dual marker rather than setting it merely because the erotic description route was chosen. The prompt explicitly forbids AI from changing/inferencing the marker.
- Added regression for female-only main heart with `dualCultivation=false`, plus prompt and UI assertions. This preserves the distinction between descriptive route and authoritative gameplay metadata.


## 2027-01-01 V576 canonical book snapshot empty-affinity normalization

- After V574 corrected runtime AbilityRecord validation, the PRE-11 cruise progressed to NPC book study and exposed a second strict-snapshot boundary defect: `resolveBookAbility` normalizes missing elemental affinity to `[]`, while the immutable definition may omit the optional field. The full book snapshot validator compared `[]` and `undefined` as different despite identical semantics.
- V576 normalizes both sides of the strict book-snapshot comparison to `elementalAffinity || []`. This does not relax non-empty affinity matching or other metadata checks. V552 now exercises the complete definition → physical book → resolved book snapshot → strict validator path, and the one-year cruise covers NPC book study during world ticks.
- The V552 suite is now included in aggregate `npm test` so this boundary remains continuously tested.


## 2027-01-01 V577 canonical book snapshot aptitude default normalization

- The V552 strict book snapshot regression next exposed the same class of normalization mismatch for `minimumAptitudeTier`: the book resolver supplies its canonical default of 1, while the immutable definition may omit the optional field. V577 normalizes the definition-side comparison to `minimumAptitudeTier ?? 1`, preserving non-default numeric values exactly.
- V552 now asserts both empty elemental-affinity normalization and the aptitude default. This does not relax user-configured aptitude requirements.


## 2027-01-01 aggregate suite ordering

- V552 canonical book snapshot and V573 initial grant contract suites now run before the long PRE-11 one-year cruise. This ensures focused U03 regressions are executed even when the long simulation reveals a later runtime issue; it does not remove or weaken the cruise gate.


## 2027-01-01 PRE-11 book-study assertion scope correction

- The 365-day world cruise correctly schedules book-study work for multiple NPCs with their own books. The previous integration assertion incorrectly required exactly one book-study invocation and one memory across the entire simulated world, although its stated requirement concerned one named female NPC and her specific owned book.
- PRE-FIX-REL-08 now records actorCharacterId and memory ownership, asserts exactly one invocation, one persistent learning memory, and one completed task for that target NPC/book pair, and separately asserts no duplicate actor/book study pairs anywhere in the cruise. This keeps the anti-repeat invariant while allowing other NPCs to study their own books.

| PRE72-027 | Profession template cloning integrity | Profession template clone and AI proposal code silently resets locked `world-unique`/`protagonist-only` uniqueness policy to `repeatable` and loses source provenance | Preserve all source constraints and provenance; where a uniqueness policy cannot be safely cloned with globally unique ability bindings, fail closed for human review rather than relaxing the rule | duplicateForBulk, professionDefinitionAiProposalRules, catalog validation, AI proposal import | FIXED IN SOURCE — V584 rejects non-repeatable/reference-template cloning, preserves repeatable uniqueness metadata and bound non-unique ability IDs, and records source template IDs; strict CI/browser acceptance pending. |
| PRE72-028 | Profession AI multi-source import concurrency | Multi-template AI previews could be imported after one of their source templates changed, causing stale/partial template context | Snapshot every source template ID/version/lifecycle; validate all snapshots atomically before importing the entire proposal batch | ProfessionDefinitionLibraryPanel, profession definition catalog, AI proposal import | FIXED IN SOURCE — V585 records and checks every source snapshot; full CI and browser acceptance pending. |
| PRE72-029 | Profession clone source lifecycle | Active profession definitions were exposed in the clone-template selector even though the proposal builder only accepts template/proposed lifecycle states | Restrict clone/AI source selection to template/proposed definitions and reject active/retired/reference sources before any proposal/import | ProfessionDefinitionLibraryPanel, duplicateForBulk, professionDefinitionAiProposalRules | FIXED IN SOURCE — V585 selector and clone helper now require template/proposed lifecycle; “以此为模板” is disabled for active definitions. CI pending. |
| PRE72-030 | ~~Custom profession application and salary guard~~ | **MERGED INTO PRE72-026.** Duplicate issue/acceptance surface; not a separate engineering unit or owner. All requirements, implementation and tests are tracked under PRE72-026 / PRE-FIX-U06. | — | — | PRE72-026 | MERGED_ALIAS — retained only for historical traceability; do not create a second work item. |

## PRE-FIX-REL-09 — V241 game-owned follow-state contract (2027-01-01)

- Reproduced at run `53099801969`: typecheck and production build passed; the 3,600-day PRE-11 world-tick integration completed and passed; the full suite then failed only at `tests/v241-regression.test.mjs:26`.
- Production contract in `domain/initialGamePayload.ts` is explicit: provider-supplied `isFollowed` is stripped and replaced with the game-owned `isFollowed: false`; its return type requires the property. The previous test expected the property to be absent, contradicting both implementation and type contract.
- Corrected the test fixture to send the untrusted value `true`, and asserted the returned object owns `isFollowed` with value `false`. Production code and game semantics remain unchanged.
- Commits: test `d5384093f42fc6863ecec6df233c655924f3de56bbed8c912ffe1cfee0b8bad4`; report `d045d9846b63f3894ef5a2099027c670c6af423e9eaa05014140600b87398400`.
- Status: TEST CONTRACT CORRECTED; fresh full workflow and all downstream acceptance gates pending. This is not release acceptance.


## PRE-FIX-REL-10 — Current remediation branch Windows compatibility gate (2027-01-01)

- Added the remediation branch to `.github/workflows/prestage-windows-compatibility.yml` without changing application source or the immutable candidate baselines.
- Windows 2022 workflow run #9 / ID `53152236704` was triggered on commit `dfd977bb3a839690b43d3cfc486d550b5f43c8e9b4f43466e2b53e2cd09e7277`.
- The workflow repeats TypeScript and production build on Windows, then runs PRE browser contract fixtures, Chromium production-startup, interrupted-turn/IndexedDB recovery, initial technique bootstrap, actual opening/ordinary story progression, and SaveBundle/archive export-import.
- Status at this checkpoint: IN_PROGRESS; no Windows acceptance claim until every job step completes successfully.


## PRE-FIX-REL-11 — Gated final bundle construction (2027-01-01)

- Final packaging was consolidated into `.github/workflows/prestage-remediation-acceptance.yml` rather than left in a separate workflow, so the release artifact is emitted by the same full acceptance job after all Linux gates and the latest Windows 2022 gate pass.
- The job queries the latest Windows compatibility run for the remediation branch, requires completed/success, and compares its tested commit with the Linux acceptance commit. Any intervening application/test changes fail closed; only documentation and workflow configuration may differ.
- Only after this check does the same job archive the complete tracked source tree, production `dist`, browser test evidence, run IDs and SHA-256 manifests into `PRE-V20.72.0-preparatory-engineering-final.zip`.
- The temporary standalone `.github/workflows/prestage-remediation-release-build.yml` was removed to avoid duplicate or default-branch-dependent release triggers.
- Status: PACKAGING GATE WIRED; artifact is intentionally absent until both current acceptance gates pass.


## PRE-FIX-REL-12 — Windows Chromium strict locator scope (2027-01-01)

- Windows run #9 / `53152236704` passed TypeScript, production build, browser contract fixtures, Playwright installation and production-preview startup smoke.
- It exposed a browser-test-only failure at `prestage-turn-recovery.mjs:94`: a global label text locator matched both participants because the second technique label contained the first label as a substring.
- Fixed by scoping each checkbox lookup to the corresponding participant section. No production UI or game-rule code changed.
- Fresh acceptance runs are required; the previous Windows run remains FAILED and is not evidence of cross-platform acceptance.


## PRE-FIX-REL-13 — V540 source-fingerprint fixture parity (2027-01-01)

- Windows run #10 / `53152591437` passed the corrected dual-cultivation participant-scoped locators, V547 faction panel, V537 dual-cultivation UI, and V539 production cruise/IndexedDB rollback.
- It then exposed a stale V540 browser fixture fingerprint: the production `resolvePlayerInterviewSource` includes `customProfessionRequest: customRequest || null`, but the ordinary-job fixture omitted the explicit `null` field.
- The fixture now uses the exact production projection. This is a test-only parity repair; production interview/salary/hire behavior is unchanged.
- Fresh Linux and Windows acceptance workflows are triggered. Windows run #10 remains FAILED and must not be counted as a pass.


## PRE-FIX-REL-14 — V542 second-dialog locator scope (2027-01-01)

- Windows run #11 / `53152838462` reached V542 after passing the previous V537, V539 and V540 browser steps.
- It exposed the same substring ambiguity in the second dual-cultivation dialog's auxiliary-skill locators.
- Scoped the V542 auxiliary selectors to the first and second participant sections respectively. No production code changed.
- Fresh Linux and Windows acceptance runs are required; run #11 remains FAILED and is not acceptance evidence.


## PRE-FIX-REL-15 — Profession library browser fixture return shape (2027-01-01)

- Windows run #12 / `53153160613` passed TypeScript, production build, V537/V539/V540/V542 browser acceptance, including the real salary acceptance receipt and two-participant scene dispatch/settlement/archive reload.
- It then failed in `prestage-initial-technique-bootstrap.mjs`: the fixture treated `resolveCurrentProfessionDefinitionCatalogV1` as an object with `.definitions`, while the production API correctly returns an array.
- Corrected all baseline-count, preview-count and imported-proposal projections to use the returned array directly. Production catalog API and game behavior were not changed.
- Fresh Linux and Windows workflows are required; run #12 remains FAILED and is not acceptance evidence.


## PRE-FIX-REL-16 — Profession browser fixture baseline identity collision (2027-01-01)

- Windows run #14 / `53154142014` passed V537/V539/V540/V542 and reached the profession library fixture.
- The fixture attempted to create `profession.life.legal-services` even though that stable ID already exists in the default profession catalog; the library correctly rejected the duplicate.
- Updated the fixture to preserve the live profession library, resolve existing IDs first, and seed only genuinely absent definitions. This removes test setup's collision without weakening production stable-ID checks.
- Fresh Linux and Windows acceptance runs are required; run #14 remains FAILED.


## PRE-FIX-REL-10 — V241 typed shared-adapter call matcher (2027-01-01)

- Run `53149438606` passed TypeScript and production build; aggregate regression then reached the V241 provider source-contract assertion and failed because it only matched the non-generic spelling `createInitialGamePayload(gameData`.
- The OpenAI-compatible provider legitimately uses a typed generic invocation and a multiline `gameData as ...` argument; Gemini uses the direct `gameData` argument. Both invoke the shared adapter with the current method's generated payload.
- Updated the source-contract matcher to recognize the adapter name followed by the current method's `gameData` within a bounded window. No production/gameplay code changed.
- Commits: matcher `9cc96e56b689c8c8cd43ac73eb9230347ce48076787792febd977c96249297ea`; report `25e5dda7622d51f3e7296fe19733beeccb82be153fd9754a6daf0caa245449aa`.
- Status: FIX COMMITTED; full workflow rerun and downstream gates pending. PRE-stage release remains OPEN.

- Matcher follow-up: corrected regex escaping committed as `a587c583c25b0e5ce4d933536265133a1d156538176f58a5d954febcf51810db`; report updated at `6bf134467ae01f2c2d8c5112144ffbb1d6d9a34dd891a343a5be65c98b929dae`. Acceptance must validate this corrected revision, not the initial matcher commit.

 
## PRE-FIX-REL-11 — Windows Chromium technique-picker selection (2027-01-01)

- Windows run `53154577502` passed opening generation, ordinary story-turn progression, authoritative world advancement/archive recovery and initial technique bootstrap. It failed in the later PRE-04/V580 faction technique picker because the E2E clicked a text node and immediately expected a conditional confirmation control.
- The production component requires a selected canonical definition row before rendering `选择此定义`. Windows run `53160046353` established the root cause: the ordinary story action had `isLoading=false` but `isTurnTransactionActive()=true`; the game correctly blocked the subsequent picker interaction with `已有游戏行动正在执行，请等待当前行动结束`. The E2E now waits for the transaction to become fully idle (not merely `isLoading=false`) before the faction workflow and includes that condition in stable-turn assertions. It then verifies the canonical row is enabled and selected before confirmation. No production UI lock was weakened.
- Production code is unchanged; no gameplay behavior is bypassed. Commit `55b07cc826b6979f59414386d02bb949455437a7c3afb227c36152c6d9e295e9`; report `db1db6cc9106c610b2cc2be9c035ae6a475113c6443f7d5e95499daec3d7c580`.
- Status: E2E LOCATOR/STATE ASSERTION CORRECTED; fresh Linux and Windows acceptance pending. Release remains OPEN.


## PRE-FIX-U06c / V593 — protagonist C-layer interview approval gate (2027-01-01)

- Source audit found that player-only application submission was enforced, but C-layer approval still treated `application.playerInterview` as optional and could hire a protagonist at base salary without interview/salary acceptance.
- Added an authoritative pre-hire guard for every C-layer approval through the unified A/B/C application service. Missing interview fails with `PLAYER_JOB_INTERVIEW_REQUIRED_BEFORE_HIRING`; an existing interview still passes through the established completed/passed/salary-acceptance resolver. This remains enforced if the player switches protagonists after submission; legacy/NPC hiring is a separate service path.
- Added V432 service-level regression with an authorized reviewer. The approval command rolls back, the vacancy remains intact and no employment contract is written when interview evidence is absent.
- Commits: service `6fdc8412a20bdeda2dedce36ccc16644278ac4e8b1dabd4fb8ebe09d308aa690`; regression `733eb76e7a4b691d0d1c56434cb650633a06df8a940a4246978626a150e71a54`; report `58745403b613c25845e97ae6ea0bcda8aa387c99ab919800d5d02075c3a9cf65`.
- Status: FIX COMMITTED; full CI and three-archetype browser integration acceptance remain OPEN.

- PRE-FIX-REL-11 status correction: Windows run `53158669707` on the first locator change failed at the new selected-state wait (15 seconds). Diagnostics committed in `a17239d818c16dc20df14f498c6e10a442d9465ded82968aa6b3e2433ada72f0`, with plain-JavaScript syntax correction `ac58ef94c65b187f9b3423de15324721a899aa4193bd86986fa73fbfe551e3ec`. Do not mark the picker E2E closed until the next run returns diagnostic state and a corrected interaction passes.


## CI feedback-cycle improvement (2027-01-01)

- Added a fast preflight before the long aggregate suite in `.github/workflows/prestage-remediation-acceptance.yml`: V241 initial-payload contract, V432 protagonist A/B/C application and missing-interview approval guard, V586 custom-profession request validation, and V587 custom-profession flow contract.
- This does not replace `npm test`, the U03/protected-system suites, or real browser acceptance; it surfaces the currently changed contract failures before the long full regression run.
- Workflow commit: `8634feff47fb24b83a72c225da6f240e93861fca9ae9b70f7173391b19d8d1bf`.


## Immutable baseline protection expansion (2027-01-01)

- Live API verification confirmed four refs and exact tips: `feature/pre-01-02-technique-progression` and `release/pre-v20.72.0-preparatory` both at `a5bd44879be467be25ecdf91e20d69b201fad806b712b432cc66a679b0ca9adf`; `candidate/pre-v20.72.0-r1` at `f02ca3aab18281c92756bfde5d75cf4123c836115ddbe8ebc082d352688397ac`; `source/r1-v20.73.72.4` at `fd8edb9dd04cfcde7d7c34d610c4218bbf58503c7188b3dc99d3c7a4d3d6deee`.
- CI baseline guard now verifies all four refs against their respective immutable SHAs before tests/build/release. The remediation branch remains separate.
- Workflow commit: `2644bf07edf975589513cb65c6d1377ee9a11252c708ba930b4fa894e492344d`.

- Follow-up diagnostic refinement: run `53159421268` showed the role-based candidate-row locator itself could not resolve the search-result element before click. The E2E now uses the visible exact-text result to capture its closest button/ancestor DOM and click target, then reports matching buttons and confirmation state. Commit `21c492f7c12289baa1ea9e492ed27e4b66f7b4472ddbdbf511eca1b24a3d94a7`; report update `ad4ba77bfc643ffcd1523d3f626ab571fc4b1e383a33ad2dc8f62201ce71e0e2`. This is still an open UI acceptance defect until a passing run proves the picker.

- PRE-FIX-REL-11 root cause/repair update: Windows run `53160046353` logs showed the game-level transaction was still active after the store loading flag cleared. Added transaction-idle waits using `isTurnTransactionActive()` before the faction UI and in story-turn quiescence checks. Test commit `f7386e6a05afbbd3e50c6e1b51f9ec70ae824d5b8d3c8354bcfb2bdc87d4f8f2`; report `b31ef312b13b0b39d3ac3c5403b66d4b6d9e89aecfe087646995d3a2282f3c87`. Await a passing Windows run before closing.

- PRE-FIX-REL-11 follow-up: Windows run `53160503581` showed a second transaction race after the test selected the faction: faction technique-catalog canonicalization was still executing while the picker was opened. Added the same `isTurnTransactionActive()`/loading quiescence requirement to the canonical catalog readiness wait, so the test now waits for both canonical catalog refs and a fully idle faction-selection transaction. Commit `f57876d6dbeb300e6d3bee0760a386e2d13fe600793efecbe67b8373072c6728`; report `7149d793cfdf1e3dfcea44cd2e9c3554e611f37550619adc840bbbb9e98f21a9`. Await new Windows pass.

- The faction picker readiness gate now also requires `useGameStore.error` to be clear; a blocked operation cannot be misclassified as a completed/idle catalog update. Commit `38cad78976d50670e4947dadcac4756ccd49ab285a05bef2e5ab1e674fd9717c`; report `2b0aa1413c6103c571f03261dd287d98547b2d66dabdb4c08affc3e2d0a7d5f0`.


## Live CI checkpoint — 2027-01-01 15:50 UTC

- Live repository API: branch `audit/pre-v20.72-final-remediation-20270101`; HEAD `451ee21454209187d5baaf14c99186ed1a2f2533dcc676a368cd0ed51148a32b`; latest push `2027-01-01T15:50:27Z`. This HEAD contains documentation updates after the latest source/test commit `38cad78976d50670e4947dadcac4756ccd49ab285a05bef2e5ab1e674fd9717c`; no production source changes followed that test commit.
- Windows run `53161292976` on `f57876d6...` is in progress; it includes transaction-idle waits after the story turn and faction catalog readiness but predates the additional `game.error === null` readiness assertion. Do not treat it as the final Windows verification.
- Latest Windows run `53161387559` and latest full remediation run `53161387548` on `38cad789...` are pending; the full run includes the focused V241/V432/V586/V587 preflight and four immutable-ref checks.
- Older full run `53154577563` on `d9193f3a...` remains in progress in the long aggregate `npm test` step. It predates the corrected V241 regex and V593 guard, so even if it completes it cannot establish current acceptance.
- Release acceptance remains OPEN. Wait for the latest 38cad-based Windows and full runs, then address their exact results before adding further acceptance claims.

- PRE-FIX-REL-11 additional sequencing correction: run `53161292976` still observed the game-busy error after the faction tab transition. Added a separate fully-idle/error-clear wait after clicking the 势力 tab and before selecting 青云宗, while retaining the post-selection catalog-idle gate. Commit `0a431c22ac7a25aaf1832d700fdd6f588c2c0cfb3d39484d7778414dbe24f151`; report `7f7643a501adba563a456ab9764917b7b44ad557434db7750fdcffc2bde94722`.

- V593 hardening: removed reliance on the *current* protagonist ID at approval time. Every unified C-layer application must carry interview evidence even if the player switches protagonists after submitting. V432 now explicitly switches the protagonist marker before attempting the unauthorized no-interview approval and still expects rollback/no vacancy consumption/no contract. Commits: service `07fb54b6a5d50495f5535f596fa8da764a12e292e533cf6dbc40c0c7e481ef97`, regression `99576d445c07c926511e3e1e1b24afaebe017b1591183e49229a75a9c6e0f504`, report `67277ae4cfab9b0a803c0b7e78087a57a1b7f7fe38503f2a50a13378742d8a6e`. Fresh CI pending.


## Live CI checkpoint — 2027-01-01 15:58 UTC

- Live repository API: branch `audit/pre-v20.72-final-remediation-20270101`; HEAD `37e8b3b564da905cbf4ace38e9d80ec6c79507b2607c6dbbeca7c7b9a3f3b6e3`; last push `2027-01-01T15:58:26Z`. Latest code/test checkpoint is `99576d445c07c926511e3e1e1b24afaebe017b1591183e49229a75a9c6e0f504`; later commits are report/register documentation only.
- Latest Windows run `53162310426` is IN_PROGRESS on the code/test checkpoint. It includes story-turn idle waits, faction-tab idle/error-clear wait, and faction-catalog idle/error-clear wait. It also includes the unconditional V593 C-layer interview gate and the protagonist-switch regression.
- Latest full remediation run `53162310344` is PENDING on the same code/test checkpoint; it includes fast V241/V432/V586/V587 preflight and four frozen-ref checks.
- Old full run `53154577563` on `d9193f3a...` completed FAILURE after about 72 minutes at the stale V241 source-text assertion `/createInitialGamePayload\(gameData/`. All earlier aggregate tests passed, including PRE-11/V529 1-year/10-year world-tick cruise, faction-delete reference guard and V240 video isolation. This run predates the final V241 regex correction, V593 unconditional guard and FactionScreen single-flight fix; it cannot certify current acceptance. The current V241 test has since been broadened to match the actual generic-typed adapter call `createInitialGamePayload<...>(gameData as ...)`.
- The latest prior Windows run `53161698691` failed because the E2E still raced faction-tab/catalog initialization and hit the correct game-wide busy lock. The latest run adds separate idle/error-clear waits at both boundaries; do not mark the UI flow closed until it passes.
- Release acceptance remains OPEN.


## PRE-FIX-U04c — FactionScreen migration/canonicalization single-flight (2027-01-01)

- Root cause: mount-time FactionScreen migration updated countries, re-rendered the component and could re-enter the effect before the first authoritative migration commit completed. A second canonicalization call then collided with the global mutation lock and surfaced the correct busy error.
- Fix: serialize the full migration + canonical catalog pass with a module-level in-flight promise. The first pass awaits migration commit and then canonicalization; overlapping effect invocations return without starting another mutation.
- Existing Linux and Windows `prestage-story-playable-e2e.mjs` already exercise this exact path; no duplicate test harness was created. Current Windows run `53162310426` predates the production fix and failed; fresh runs after commit `8261de4627e4eccc77e8db0dd2ff1cba401dc50d8a142b13868c737a43b2ab2e` are required.
- Report: `1c1ade72469fed1c2215bc75bb92db35e3731d507b698cb445b4d52361bd19c6`. Status: FIX COMMITTED, VALIDATION OPEN.


## Fast focused preflight workflow (2027-01-01)

- The aggregate `npm test` workflow has a long-running integration span (the current historical run `53154577563` has remained in its full-suite step for over an hour). To avoid waiting that long for focused fixes, added `.github/workflows/prestage-fast-regression-preflight.yml`.
- On relevant remediation code/test pushes it independently runs typecheck, production build, V241 initial payload, V432 unified admission/C interview gate, V586/V587 custom-profession contracts, and the real opening/story/FactionScreen migration browser E2E on Ubuntu Chromium.
- This supplements, and does not replace, the full `npm test`, all other browser suites, Windows 2022 compatibility, protected-system audit or release artifact verification.
- Workflow commit: `6aa1039aca60243bd99595d13af966e9b21552af367281b85b729e0c1a5f4db3`. The workflow itself is configured to run on its own path change, providing an immediate current-branch validation.


## Fast preflight checkout correction (2027-01-01)

- First fast-preflight run `53163103660` failed before any test: `actions/checkout@v4` initialized a SHA-1 repository and could not fetch the repository's 64-character SHA-256 commit ref (`fatal: couldn't find remote ref`).
- Main and Windows acceptance workflows already use the repository's required `git init --object-format=sha256` + authenticated exact-`GITHUB_SHA` fetch. Replaced the fast workflow's generic checkout with that established SHA-256-aware checkout pattern.
- Workflow commit: `872be571bc8a127eb8ca53db75c6e7627ed78d224bf2f1e313a7fca5c0eaf909`. Fresh fast preflight is required; the failed run did not execute any checks.

- Fast preflight run `53163355830` passed the SHA-256-aware checkout, then failed in `actions/setup-node` because the repository has no committed npm lockfile and `cache: npm` requires one. Removed the unsupported npm cache setting; dependency installation remains explicit via `npm install --no-save`. Workflow commit `1866f76d63b02e31cc0078feb80e740b1a148aadf5df0359b81967909cfb34de`. Fresh preflight required; no tests ran in the failed attempt.

- PRE-FIX-U04c validation refinement: after the production single-flight fix, Windows run `53162883309` no longer reproduced the global busy error; the remaining failure was the E2E selecting an unscoped exact-text match. The browser test now scopes the row to the actual technique-library modal and clicks the ancestor row button directly, while recording pointer-events/disabled state. Commit `acc477c32dcd250f29cb66fa4cc544b75b30a82f1b919ed1f1e7d792868e1e9a`; report `2c6943c180ad2d36c65c586c4f757e82c26efee33757f35c35b94b13a10eb994`.

- Aggregate run `53154577563` final result: failed at `tests/v241-regression.test.mjs:45` because its triggering SHA still contained the obsolete literal-call regex. It did not fail in the 10-year PRE-11 cruise or the preceding regression tests. Current branch test source has a later, type-argument-aware assertion; the fresh fast/full runs must verify it.

- V432 fast preflight exposed an invalid test fixture: the employment-only bar/venue job was configured with `positionTier: 2` but `minimumSkillTier: 3`, so the production plan correctly excluded it. Raised the fixture's position tier to 4 and added an assertion that the applicant's skill is actually eligible; no production admission rules were weakened. Test commit `02b2dcbd731b99a172a243c2950b8312e9acd21af16a958acfa4b02bd8777c1f`. Fresh preflight pending.

- V432 follow-up: the first venue fixture correction exposed a second fixture mismatch: the bar/venue faction tier was 2 while the applicant's only matching skill was tier 4, and the test inspected `eligibleSkills[].id` although the domain contract exposes `skillId`. Set the venue tier to 4 (consistent with the applicant skill) and assert the canonical `skillId`. No eligibility rules changed. Commit `2dead0e126a5e378df34f8fce6f34b9c905faa26e97ba3c8bd1b14c3a35d6997`. Fresh preflight pending.

- V432 preflight follow-up: after the venue fixture passed its eligibility contract, the service-level test loader failed because its isolated TypeScript build did not emit `domain/professionDefinitionLibrary.js`, a real transitive dependency imported by `services/factionAdmissionService.ts`. Added `domain/professionDefinitionLibrary.ts` to the V432 test build roots so TypeScript emits the domain dependency graph. This is test harness completeness, not a production behavior change. Package commit `a854d1030f1c6385c251db40a567c33b412d39ece7f1ee0c4b98bac6539376b3`. Fresh fast preflight pending.

- Fast preflight now passes V241 and V432. V586 then exposed an incomplete isolated TypeScript build: its script compiled `factionAdmissionRules.ts` without the `types.ts` + `domain/v432ModelExtensions.ts` declaration augmentation that adds `Character.territorialAffiliations`, causing TS2339/implicit-any errors in the test build only. Added those roots; production typecheck/build already pass. Package commit `ef0bae7c3780d2b7856e4a665336222dff0df06c5b67dff23a30a97782907cbc`. Fresh preflight pending.

- V586 follow-up: V586's isolated build still lacked the actual `Character.territorialAffiliations` augmentation; source search confirmed it is declared in `domain/v423ModelExtensions.ts`, not V432. Added the correct V423 model extension root alongside V432. This is a test build graph correction only. Package commit `1c93398224933006deb1df36df9504a5a454d7bd97d266271ce07a3fcb15c447`. Fresh fast preflight pending.

- PRE-FIX-U04c picker diagnostic: Windows run `53164387316` no longer reported the global busy error; the modal was initially found, but the selection assertion failed and its catch block then timed out because it queried the modal through the same locator that had disappeared. Replaced that catch-path query with global page DOM capture (all fixed dialogs, page text, matching rows and selected buttons) to expose whether the modal actually closes or only loses the selector text. Commit `ee3cc95185bf5dac4240cbf1b90fa7676624b8fc402218e168699bfd2b2de70f`; report `a38db8629aaf0214125f5af96cac664b402879cd0d6c1d33175a651b2bd44b4d`.

- Fast preflight run `53164900873` passed TypeScript, production build, and focused V241/V432/V586/V587 tests, then failed only while installing Playwright 1.55 on the `ubuntu-latest` image (runner had moved to Ubuntu 26.04, unsupported by that Playwright version). The main acceptance workflow is already pinned to Ubuntu 24.04; pinned the fast preflight to `ubuntu-24.04` as well. Workflow commit `d3e20f1ae67765f7db66e42bd8475cc7ebd61261451943bbdfa90e3f99061ad9`. Fresh fast browser preflight pending.

## PRE-FIX-U04d — FactionScreen nested-modal backdrop guard (2027-01-01)

- Root cause: the FactionScreen backdrop unconditionally called `onClose()` on bubbled clicks. The unified technique picker and other nested modals are siblings of the inner content wrapper, so interacting with them closed the parent FactionScreen.
- Fix: close only when the actual backdrop receives the click (`event.target === event.currentTarget`); nested modal interactions remain inside FactionScreen. Backdrop dismissal remains available.
- Commit: `39aed79f334e079b3cdb182eef7bc9c02703ff63796bd1bd53d9526aa28de9ec`; report: `eb181de2f952325658a89fcc105c25cadcb34fbd47c48c1dd25fa11e56e00e19`.
- The existing story-playable E2E directly exercises this nested picker path. Status: FIX COMMITTED, VALIDATION OPEN.

- PRE-FIX-U04d test progress: Linux fast-preflight `53165680674` passed focused V241/V432/V586/V587 tests and successfully opened the nested picker, selected the definition and clicked “选择此定义”; the remaining failure was the success-message assertion. The target 青云宗 fixture was incorrectly pre-seeded with the same default definition, so the production service correctly returned “already associated”. Changed the target faction catalog to start empty while the source 赤焰门 retains the definition, making the browser flow test a genuine new association. Commit `4621a498f4a5a61f75c55c4c0f84f0ff39159fd3c2a6880fda947e1923f6b250`; fresh Linux/Windows E2E pending.

- PRE-FIX-U04d follow-up: after the target-catalog fixture was emptied, run `53165988871` still timed out waiting for the “已添加统一功法” message. Added failure diagnostics capturing the actual UI message, target/source offer refs and selected definition after the add click. This will distinguish a canonicalizer relink, service rejection, or message-contract mismatch before changing production logic. Test commit `b5a3270a25a9ecf4f77b873ffb26891201d0c4adec33a4f997ba00214f5d4613`; fresh Linux/Windows E2E pending.

- PRE-FIX-U04d fixture refinement: FactionScreen's migration creates canonical default technique offers for both sects; the add-service canonicalization can therefore resolve a default-category candidate against an existing target offer. The browser fixture now retains both factions' default catalogs and adds a shared source-faction definition with unique `technique/阵法统筹` subcategory, absent from the target defaults. The UI add flow must now create a genuinely new cross-faction reference, after which edit/remove verifies shared lifecycle. Commit `115fe427ed52356e7b637cd44c8562d0fc91b41dc8c4a80640365872a8b7c860`; fresh Linux/Windows E2E pending.

- Fast preflight run `53166606491` completed the focused regression stage but remained in the Playwright install step for an extended period while `--with-deps` attempted an apt package installation on the managed Ubuntu 24.04 runner. The fast-only workflow now installs the Chromium browser without re-running system dependency installation; the standard full workflow retains its established `--with-deps` setup. Workflow commit `5c90d5a0f1279d7c3437441aeb4db9deef62e6fa48003c67a969207290017e4c`. Fresh fast browser preflight pending.


## PRE-FIX-U04d / CI-PORTABILITY-01 — fixture contract and portable TypeScript test runtime (2027-01-02)

- Current branch HEAD at investigation: `35a7043118bda203b6d904be5d442f7adf86dc4e642579c5fb0623445cd11b41`; repository last push `2027-01-01T16:41:26Z`. Baseline refs remain separate and untouched.
- Fast Linux and Windows browser workflows both reached the real opening/story-turn flow successfully, then stopped before faction-screen UI because the browser seed fixture itself violated the registered PRE-04 template contract. The fixture created a `spirit_technique / 精神修炼` row with `effectMode=passive` and `effectScope=self`; the canonical template requires `state / spirit_cultivation`. Corrected only the test fixture to the actual registered template. Production validation was intentionally not weakened.
- Full aggregate regression run reached V241 successfully and passed PRE-11/V529 1-year/10-year world-tick cruise, V502 faction deletion guard and V240 video isolation. It then failed at V242 because the test imported TypeScript from a developer-specific absolute path `/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript`. Changed the test to resolve the project's declared `typescript` devDependency with `require('typescript')`.
- Added `test:v242-launcher` to the fast preflight so this portability regression is caught early. Commits:
  - fixture contract: `7cb076693c4986cf378f965a89b984360403be840b9d8e0846bf213b0ca66510`
  - TypeScript module resolution: `cf78b8707dadf9361b5b67d1a7c8c01c89423d15027e34a125dc5a6cf88d641b`
  - fast preflight coverage: `a6f5da61667871892205e59e7e9e115c875d3035cb1f165d5f03e379c72b903e`
- Validation is OPEN pending fresh Linux/Windows browser and aggregate suite runs. The first fixture-corrected Linux run now advances through migration and picker opening but fails because the E2E's heuristic candidate lookup returns null. Replaced that heuristic with exact source-offer `definitionId@definitionVersion` resolution and explicit diagnostics; commit `00342a72d4aaef64263253119a814964068efbb72a53266a7626484ab6b143a9`. This is not yet evidence of a production catalog defect; next run will determine whether the exact reference is missing, retired or simply not matched by the prior test filter. These corrections do not change production gameplay, technique semantics, dual-mode rules, content policy, relationships, or persistence.


## PRE-FIX-CI-PORTABILITY-02 — V242 initial payload contract assertion (2027-01-02)

- After replacing V242's hard-coded global TypeScript import with the project dependency, the fast preflight reached the test and exposed a second stale assertion: it expected `isFollowed` to be absent, while the shared production `createInitialGamePayload` contract deliberately strips provider-supplied `isFollowed` and writes the game-owned value `false`.
- The fixture deliberately supplies `isFollowed: true`; the correct security/ownership assertion is that the result has an explicit `isFollowed` property whose value is `false`, not that the field is omitted. Updated V242 accordingly; production payload behavior remains unchanged and matches V241's corrected contract.
- Commit: `a51fb3e59e4125e6765ba96f802c7ee794fb956765fd40ed7d30989426a09cbd`. Added V242 to fast preflight in commit `a6f5da61667871892205e59e7e9e115c875d3035cb1f165d5f03e379c72b903e`.
- Validation remains OPEN pending fresh fast, full aggregate and Windows/Linux browser runs.

- Trigger wiring correction: the fast workflow initially ran V242 because it was included in the command list, but its `push.paths` filter did not include `tests/v242-launcher-and-initialization.test.mjs`. Added that path so future V242-only changes cannot bypass focused preflight. Commit `ad1408870e04316164cfeb00a00ae140a7abc53fd8f7bd8a8efcbad576eb9a57`.

- V242 follow-up: the TypeScript dependency path was fixed, revealing its stale `isFollowed` expectation. V242 now asserts the provider-supplied `true` is replaced with an explicit game-owned `false`, consistent with `createInitialGamePayload` and V241. Added the V242 test file to the fast workflow's path filter. Commits `a51fb3e59e4125e6765ba96f802c7ee794fb956765fd40ed7d30989426a09cbd`, `ad1408870e04316164cfeb00a00ae140a7abc53fd8f7bd8a8efcbad576eb9a57`. Fresh run pending.
- Faction UI integration follow-up: Linux and Windows show the canonical source/target technique offers in the screen but the test's immediate candidate lookup sees no definition refs. The first attempt to return an object from async `waitForFunction` produced `false` and was invalid instrumentation, not proof of production rollback. Replaced it with the known boolean wait predicate plus a separate immediate `page.evaluate` snapshot; commit `999524196bc0e659e6573635cb827cf9eadfb2c4e998ac65a9af232ec1972958`, report `27626a01801a30e05a85158f014cb8b171d21915c8d643c94eea3ae8d186c186`. Production change remains withheld until the next run confirms the actual store state.

- Root-cause confirmation from Linux Chromium run `53243066692`: FactionScreen migration did reach canonicalization, but the E2E fixture was rejected with `FACTION_TECHNIQUE_LEGACY_EFFECT_PROFILE_REQUIRES_REVIEW`. It manually overrode the deterministic spirit-growth profile with `500`, which did not match the registered tier/quality formula or include the template's ruleset/schema fields. The production fail-closed behavior is correct; removed the fixture override and retained the default generated profile. Commit `16650dc93ea149290a3974826987a0e026d0e1113bea7ff389a1b8173195912d`, report `e41cd1620c8df1004577d259a100d02239a1771e21f490bf4865fc4bf1bb978c`. Await fresh Linux/Windows E2E before closing.


## PRE-FIX-U04e — legacy faction course books must omit absent technique identity fields (2027-01-02)

- After the canonical effect-profile fixture correction, the real browser flow successfully canonicalized both factions and opened the unified library. Selecting the cross-faction definition then reached the authoritative add transaction but failed during post-command canonical readback with `TECHNIQUE_DEFINITION_REFERENCE_INVALID:faction-course:pre04-ui-country:factions[0].libraryOffers[0]`.
- Root cause: `createDefaultFactionLibraryOffers` always materialized `definitionId: undefined` and `definitionVersion: undefined` on ordinary vocational course books. The strict cross-object reference collector intentionally treats the *presence* of either identity field as a reference and fails closed on malformed identity. These course books have no immutable technique identity; the builder must not create own-properties with undefined values.
- Fix: `createDefaultFactionLibraryOffers` now rejects a truly partial identity pair, conditionally writes both identity fields only when both are defined, and leaves legacy course books without either field. The strict reference collector remains unchanged, preserving fail-closed handling of actual partial references.
- Regression: extended V578 to assert no own identity fields for legacy course books, no reference records for such books, and rejection of a genuinely partial reference. Added V578 to the fast preflight command and path filters.
- Commits: production `1515c969f0198ebe085d87f1b7eccc0ac1bab38116558cec3b83a6bde2f5684f`; regression `6e827b5135796bc390a76d80c77cc1790074c0791ca2844076c62104760b5f19`; fast CI `f04f0b2a67f53640b1bcb89291b8d4d987bcdb2a12a7361ae76bb33e3d63465b`.
- Status: FIX COMMITTED, VALIDATION OPEN. Fresh fast Linux, Windows browser, full aggregate, SaveBundle and faction lifecycle browser acceptance remain required. No relationship, dual-mode, content-policy, technique numerical balance or gameplay flow was changed.
- V578 test wiring correction: the new regression fixture calls `createDefaultFactionLibraryOffers`, which is exported by `domain/factionLibraryRules.ts`, not `domain/factionAcademyRules.ts`. Corrected the test to import the owning module explicitly. Test commit `4ae7677391051ceb1bf3f730bee0f2ee8ddfb482998d6fb9dfb44ef39c740c80`; fresh fast/full CI pending.
- V578 harness correction: the domain-only canonical catalog regression does not invoke `factionTechniqueCatalogService`, but its script unnecessarily included that service as a TypeScript root. That pulled browser-only `import.meta.env` provider modules into a CommonJS test build and failed with TS1343/TS2339. Removed the unused service root; service integration remains covered by real browser tests and the full application build. Package commit `9ad07dbbf0c4305c04a2fac47881ef7b9a89736389882ad3f0262d4bf90f60df`. Fresh fast/full CI pending.
- V578 regression follow-up: the first focused run passed V241/V242/V432/V586/V587 and compiled the domain-only catalog test, then the test module failed to parse because the new `legacyCourse` fixture name duplicated an existing later fixture binding. Renamed the new binding to `legacyCourseBookSource`; no production changes. Test commit `83aeceee97e124e14973cc5b2ef8e4eff25463979e94d4f030cfc9808be3f84`. Fresh preflight pending.
- V578 test import follow-up: a second reference to the new builder remained in the partial-reference assertion and still used the academy module. Corrected it to call `factionLibraryRules.createDefaultFactionLibraryOffers` as well. Commit `fc6271512c13f25c32c3c5db0fb01378354ec5be9ef3a4d2f25bbb8bf6bd8aae`. Fresh preflight pending.
- V578 fixture import follow-up: the fast run on `fc627151...` passed V241/V242/V432/V586/V587 and the new optional-identity assertions, then reached a pre-existing legacy-book recovery fixture at line 74 that still called `academy.createDefaultFactionLibraryOffers`. Replaced the final remaining call with the owning `factionLibraryRules` module. Test commit `446ef7636f844a55711f2b4d05e15b1bf2804559d3232cbdb31aeadf845b057d`. Fresh preflight pending.
- V04e defensive compatibility refinement: the builder's partial-reference scan now guards null rows before reading identity fields, preserving the pre-existing behavior that filters malformed/null course rows rather than throwing a raw property-access error. Actual partial identity pairs still fail closed. Commit `1f9ecdd8fc4a274ee53e5a9cfcfaa0e8bd2c3065513424d9828718afae0e9424`. Fresh CI pending.
- V04e regression completion: V578 now explicitly passes a `null` row alongside a valid legacy course and asserts the builder filters the null row exactly as before. Test commit `9e975a5b97fb6a3cfe8494d1a52f63d6cc2ca1735ffa6f17edb3fe5712106e09`. Fresh preflight pending.
- PRE72-007 add-readback follow-up: after removing the malformed undefined identity fields, the browser test now canonicalizes the two faction catalogs and selects the exact cross-faction definition, but the add command still fails `FACTION_TECHNIQUE_CATALOG_READBACK_NOT_CANONICAL`. Added a pure V578 reproduction of the exact add shape (build canonical catalogs → build target offer + library snapshot → canonicalize/read back) to isolate whether the idempotence defect is in the domain canonicalizer or the authoritative store transaction. Test commit `c811b0d6556730d938cef14a19b66a10dc282ef39b49dcfa994503787d9e6060`. Production changes withheld pending this reproduction.
- V578 add-readback reproduction now confirms the pure `canonicalizeFactionTechniqueCatalogs` path itself reports `changed=true` after an otherwise valid cross-faction add. The assertion has been expanded to print exactly which of `learningOffers`, `techniqueOffers`, and `libraryOffers` differ, their before/after snapshots, and any unexpected definitions-to-create. This narrows the production `FACTION_TECHNIQUE_CATALOG_READBACK_NOT_CANONICAL` to a deterministic domain-level idempotence defect rather than a browser-only issue. Diagnostic test commit `9eecffb2112404358f71b2f8e5c515c0b98be0a3dfb25574c9ba15c718bf1d37`.
- V578 diagnostic refinement: the first field-diff compared the post-canonicalization result with the target faction *before* the add, so the expected appended offer/book appeared as a false positive. Corrected the comparison to use the exact post-add input snapshot and added per-offer added/removed/modified-field diffs for both target and source factions. Commit `4451aebca605c3dc7d9a2801b0fa2a4f4aecddd13b86d039e7995fe5c6a376b1`. The canonicalizer idempotence issue remains open pending the accurate diff.


## PRE-FIX-U04f — canonical technique offer snapshot must not create undefined own-properties (2027-01-02)

- Accurate V578 field-diff showed the domain canonicalizer's post-add result had no added/removed/modified offer records by ID; the first diagnostic missed that `stableValue` sees own-properties whose value is `undefined`, while JSON serialization omits them. The defect was in `buildFactionTechniqueOfferSnapshot`: it spread the new offer, then explicitly wrote optional fields as `undefined` whenever the immutable definition did not specify them.
- A new offer created by `buildFactionTechniqueOfferFromDefinition` correctly omitted absent optional fields. Its immediate canonical readback added undefined-valued own-properties (`minimumEnlightenmentTier`, `requiredProfessionCategory`, `minimumProfessionTier`, `damageMode`, `elementalAffinity`, etc.), causing `canonicalizeFactionTechniqueCatalogs.changed=true` on every just-added offer. The service therefore rejected its own valid add transaction with `FACTION_TECHNIQUE_CATALOG_READBACK_NOT_CANONICAL`.
- Fix: `buildFactionTechniqueOfferSnapshot` now clones the input, removes the optional compatibility keys, and conditionally re-adds only values actually present in the immutable definition. This preserves exact definition semantics, removes undefined own-properties, and makes the same representation idempotent under `stableValue`. No technique effect values, balance, gating, dual-mode behavior, or library version semantics changed.
- Commit: `3695bbe3901d30b69352d7fa119721f317374239ade4cade4ee4ff53d97d5351`. V578 now reproduces cross-faction add + exact book snapshot + immediate canonical readback and reports per-record diffs if it regresses.
- Status: FIX COMMITTED, VALIDATION OPEN. Fresh V578, Linux/Windows browser add/edit/remove, SaveBundle, full aggregate and final artifact checks required.
- V04f regression strengthened: after canonical add/readback the test now explicitly asserts that absent definition fields (`minimumEnlightenmentTier`, `requiredProfessionCategory`, `minimumProfessionTier`, `damageMode`, `elementalAffinity`) are not materialized as undefined own-properties, in addition to requiring the second canonicalization to be unchanged. Test commit `24b85772d6bd9d3e55099826da56a2b0a95c723064ccab4ac63c3edbdb7ccec9`.


## PRE-FIX-U04g — informational game-clock overlay must be click-through (2027-01-02)

- After PRE-FIX-U04e/U04f, the browser story-playable flow successfully created the cross-faction catalog link, verified the shared immutable version, edited it to a new version and confirmed both faction references synchronized. It then failed closing the unified library because the fixed top-right GameTimeDisplay overlay intercepted the close-button pointer event.
- The clock display is informational and contains no controls. Added `pointer-events-none select-none` to its fixed overlay so it cannot block modal controls underneath. Added a browser assertion that computed `pointer-events` is `none` immediately before closing the faction modal.
- Commits: UI fix `2cddb1807c31acc9429b532bf34c30499284eb57a0d30c1ab1ca82cc85d30ea8`; browser regression `1e692bf3ddfaa398140979f002666d2bab1887c3760ec009894b302d6677afda`.
- Status: FIX COMMITTED, VALIDATION OPEN. Fresh Linux/Windows E2E must continue through removal, save/readback and all remaining browser acceptance.


## PRE-FIX-REGRESSION-02 — stale V245 caller allowlist and SaveBundle expectation (2027-01-02)

- Latest Linux aggregate run `53245722515` passed the long PRE-11 real 1-year/10-year world-tick integration, V241/V242, and the preceding regression set, then stopped at V245 because the static caller allowlist did not include `components/DualCultivationSceneDialog.tsx`. Source review confirms this is a legitimate explicit UI submit path: it validates each selected female participant and their owned female-only dual-cultivation techniques, composes the complete prompt, then triggers the locally uploaded video before independent gameplay dispatch. Added this UI component to the allowlist and added source-order assertions that prevent triggering before participant/ability validation and prompt composition. No gameplay or video-store production behavior was changed.
- Latest Windows Chromium run `53245722490` passed launch, recovery, the V537 multi-participant dual-cultivation production flow, initial technique bootstrap, and the complete opening/choice/second-scene/world-tick/archive flow. It then failed because the SaveBundle fixture's expected catalog snapshot omitted `libraryDefinitionPresent`, while the restored world correctly contained the canonical immutable definition referenced by the faction offer and book. Extended the pre-export seed snapshot to explicitly expect that property as `true`; this strengthens rather than weakens the persistence assertion.
- Fast preflight now triggers on both changed test files and executes `test:v245-regression` plus the SaveBundle archive/catalog roundtrip browser test, so these exact regressions are covered before the long aggregate suite. Windows and full aggregate workflows also trigger on `tests/**`.
- Commits: V245 contract `50072d563ef40df7d2fc3f4a8a40d01bcbea901df4ee06b2f47299ebf82dcda3`; SaveBundle contract `e27add7e055ad31505d9cf36de60b807e021cf1232f64b60c82482a18f3eae4`; fast workflow triggers `d754b990e5ab941be775fefc530c8850d59e4db292e4ac482de0d2ed8c85c2d5` and `4985fddc6f2d7e756627689074d2244d95ce9c7d07a262f4c9c1ad21d9804dbd`.
- Status: TEST-ONLY CORRECTIONS COMMITTED; validation OPEN. Must pass fresh focused preflight, SaveBundle browser roundtrip, Windows browser suite, full Linux aggregate suite, and release artifact checks before PRE acceptance.


## PRE-FIX-REGRESSION-02 — fresh targeted and Windows acceptance results (2027-01-02)

- Focused Linux preflight run `53258131519`, exact test/workflow snapshot `4985fddc6f2d7e756627689074d2244d95ce9c7d07a262f4c9c1ad21d9804dbd`: SUCCESS. TypeScript, production build, focused V241/V245/V432/V586/V587 and V578 checks, SaveBundle 3,600-scene archive/canonical faction catalog export-import roundtrip, and the real opening → ordinary choice → second scene → world tick → archive commit + faction catalog lifecycle E2E all passed.
- Windows Server 2022 Chromium run `53258071831`, exact test snapshot `e27add7e055ad31505d9cf36de60b807e021cf1232f64b60c82482a18f3eae4e`: SUCCESS. Windows TypeScript/build, production startup, IndexedDB interrupted-turn recovery, opening-world technique bootstrap, ordinary story progression, and SaveBundle export/import with 3,600-scene archive and canonical faction technique/book references all passed. Artifact `18449259802` (`PRE-stage-Windows-compatibility`) contains the run summary.
- An earlier Windows run `53258068547` at `50072d56...` ran before the SaveBundle expectation correction and failed only on the stale fixture omission; the fresh `e27add7e...` run above includes the corrected test and passes.
- The long Linux aggregate run `53258068511` at `50072d56...` remains IN_PROGRESS. Its TypeScript, production build and fast preflight have passed; full existing regression suite, U03/dual-mode/archive suites, Linux browser acceptance and candidate packaging remain pending.
- Release status remains OPEN: these targeted and Windows results close only the two identified regression-contract issues, not PRE72-022/023/024/025/026 or the remaining U01–U10 traceability and browser gates.


## PRE-FIX-U06D — Three-archetype admission browser gate (2027-01-02)

- Added `tests/browser/mount-faction-admission-archetypes.tsx` and `tests/browser/prestage-faction-admission-archetypes-e2e.mjs` to cover territorial-government A/B/C, member-organization B/C, and employment-only venue C-only application flows using the real UI and existing authoritative approval/hire services.
- Added `PRE_FIX_U06D_THREE_ARCHETYPE_ADMISSION_BROWSER_ACCEPTANCE_2027-01-02.md` as the distinct closure report. This is an evidence/acceptance subunit under U06, not a second application or hiring implementation.
- Wired the test into fast Linux, full Linux and Windows Chromium workflows. No production gameplay code was changed.
- Status: TEST AND CI WIRING COMMITTED; fresh Linux/Windows execution and full release gates pending.


## PRE-FIX-U06D-UI — Completed admission decision readback (2027-01-02)

- Fresh browser execution reached the final C-layer approval for the three archetypes, but the reviewer panel removed an application as soon as its final selected dimension changed the application status to `approved`. The authoritative approval/hire path had completed; the success message was removed with the filtered application card, causing the browser acceptance gate to time out while waiting for final readback.
- Fixed `FactionAdmissionReviewPanel` to retain the latest ten completed approved/rejected applications as read-only history, label terminal application status explicitly, and suppress all further decision buttons for terminal applications.
- Extended U06D browser acceptance to assert the final approval message remains visible, the application status is fully approved, and no further decision buttons remain.
- Added diagnostic reporting to the browser test timeout path (active transaction, in-flight command IDs, world version and persisted dimension statuses) to distinguish future UI visibility failures from genuinely pending authoritative commands.
- This is a U06D presentation/readback subunit, not a second approval workflow. It preserves authoritative service, A/B/C authority checks, salary acceptance, vacancy accounting and the PRE-07 distinction between employment and membership.
- Commits: reviewer history fix `a28090c57e5a8167e0098f8b078de2339095653861bdda4e16ac3d77933e962e`; browser assertion `0d3017a514c847fc49e8f07c99a69c60febd8216123210b68b59a3b807909b85`; diagnostics `b1584c983a6aa48d2a3df36072d5a3a634f91dddf5c11c95ad4e487d7dbc34de` / `16a1f565d2712284ae3f43fdcad7c0b6fb8bc19121bbe1a0d712e782fddcab60`.
- Status: U06D SUBUNIT CLOSED — Linux integrated preflight `53275146139` and Windows integrated compatibility `53275052181` PASS; parent PRE72-026 and overall PRE release remain OPEN pending full aggregate and custom-profession acceptance.
- Windows evidence: Chromium run `53271725205` passed typecheck/build, startup and interrupted-turn recovery, initial technique bootstrap, ordinary story progression, 3,600-scene SaveBundle roundtrip, and the full three-archetype approval/salary/hire/readback flow. Compatibility artifact `18454949172` (digest `93cf8ed39ea32022f7e573cd531ade01f1d5da955939fdb90d50baa67d3d7eeb`). U06D is closed; this does not close the parent PRE72-026 or the stage release.

- Linux browser readback: government A/B/C, member-organization B/C and employment-only venue C all completed successfully with the expected membership/contract/territorial readbacks. SaveBundle (3,600 scenes), normal story progression, focused regressions, typecheck and build also passed in the same preflight. Full report: `PRE_FIX_U06D_THREE_ARCHETYPE_ADMISSION_BROWSER_ACCEPTANCE_2027-01-02.md`.

- The follow-up run showed the tier-only fixture change was insufficient: `sanitizeAndCalculateStats` correctly treats cultivation EP as authoritative and recomputed tier 1 from the stale fixture EP value of 2. The browser fixture now derives EP with canonical `getEPForTier(cultivationTier, 1)`, aligning the tier/EP pair before canonicalization. This preserves, rather than bypasses, the progression model. Commit: `29feb51ff4688df1bd5f9786515f1f9bbff09f9bc94746a0aaf3eb58701662e2`. Fresh Linux/Windows reruns pending.

- The subsequent Linux U06D run passed the government A/B/C case and the completed-history readback, then correctly rejected the association B application: the fixture applicant was cultivation tier 1, while the default tier-5 association (organization rank 7) requires cultivation tier 5. The test fixture now supplies cultivation tier 5, preserving the real association membership policy and the existing tier-4 profession skill. No production admission or membership threshold was relaxed. Commit: `2062f713cfe7cfd83dd9d86d30e7730703cfc0480762c66cc5c8630e72c78aca`. Fresh Linux/Windows reruns pending.

- Follow-up browser run `53270604553` verified the reviewer-history fix: the territorial-government A/B/C application completed and reported all three dimensions approved, one active employment contract and one active membership. The run then exposed a false-negative in the test fixture for the next archetype: all three cases intentionally share one protagonist, so the valid resident affiliation granted by the first case remained in the protagonist's global list. The test incorrectly asserted that the list must return to zero for the non-territorial member organization. It now snapshots territorial affiliations before each submission and requires non-territorial archetypes to preserve that exact set. No production territorial logic was changed. Commit: `24f2477116ae2a841b7cda3033dbb2c59019287ec87203719bd129c831b6a8a4`. Fresh Linux/Windows reruns pending.

- Diagnostic confirmation: Linux pre-fix browser run `53270339569` reported `applicationStatus=approved`, `dimensionStatuses={A:approved,B:approved,C:approved}`, `activeTurnTransaction=false`, and no in-flight commands, while the panel showed its empty-state message and no C button. This proves the business transaction completed and isolates the defect to terminal UI readback/filtering. Full details are in the U06D acceptance report.



## PRE-FIX-REGRESSION-03 — portable V247 TypeScript module resolution (2027-01-02)

- Full Linux aggregate run `53263206358` passed TypeScript, production build, the 3,600-day PRE-11 world-tick cruise, V241–V245 and the global content-policy checks, then failed before V247 setup-normalizer assertions because the test required the stale runner-specific path `/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript` while the current runner was Node `v22.23.5`.
- Replaced the absolute path with `require('typescript')`, using the repository-pinned devDependency. No production source or content-policy/dual-mode behavior changed.
- Added V247 to the fast regression preflight and full remediation acceptance preflight, and added its test path to fast workflow triggers.
- Report: `PRE_FIX_REGRESSION_03_NODE_TYPESCRIPT_RESOLUTION_2027-01-02.md`.
- Commits: test `b009a30fa64333f45774012e2cbfd8c396213d5c1ac0e27c336d5c537e98cea0`; fast CI `fab0507e9675219d3a142b45d17290d9034adfe9ddd5bb459d0217c21ed73885`; full CI `700b43bfc1eaa80ade7838ddeecb85baece9eed05738d4818515bb7c63384d8c`; report `a55100567d34f8f8c30cdae4b0795bd0e357c104e2f719610abe64d85285bd27`.
- Status: FIX COMMITTED; V247 focused Linux preflight PASS in run `53272422741` (SHA `fab0507e9675219d3a142b45d17290d9034adfe9ddd5bb459d0217c21ed73885`); Windows and current full aggregate acceptance pending. PRE72-024 and overall PRE release remain OPEN.



## Live continuation checkpoint — 2027-01-02

- Continuation branch: `audit/pre-v20.72-final-remediation-20270101`; baseline `a5bd44879be467be25ecdf91e20d69b201fad806b712b432cc66a679b0ca9adf` and protected baseline refs remain unchanged.
- Latest verified repository API `pushed_at` before this checkpoint update: `2027-01-02T08:34:49Z`; current code HEAD at that snapshot: `7fb53ceb321d9a944b6539529303f077317493da9b3b918cfa090f53cbdf7b35`. Documentation commits after this code checkpoint do not change application/test behavior.
- PRE-FIX-U06D is closed as a subunit: Linux Chromium `53271725206` and integrated Linux preflight `53275146139`, plus Windows Chromium `53271725205` and integrated Windows compatibility `53275052181`, passed the three archetype UI → application → authorized A/B/C decision → salary acceptance → hire/vacancy → readback flow. Successful Windows summary artifact `18456661276` (SHA-256 `1f7d7461ff12802978cca0fac2ccfa34661686ee3a61efcb27f6d9d37d3bc963`). Parent PRE72-013/015/026 retain only the explicitly listed unproven direct-entry, tier-progression and custom-profession-specific requirements.
- PRE-FIX-REGRESSION-03 test repair: the V247 test now resolves local `typescript` instead of a stale runner-specific absolute path. Fast Linux preflight `53272422741` passed V241/V247/V245/V242/V432/V586/V587/V578, TypeScript/build, 3,600-scene SaveBundle, ordinary story play and U06D browser E2E. Windows compatibility `53272349902` also passed on SHA `b009a30fa64333f45774012e2cbfd8c396213d5c1ac0e27c336d5c537e98cea0`.
- Fresh full acceptance run `53272583770` (trigger SHA `fe914047f44e5a9715af8603a704c55046990a5afb432e7743d932fd1c50695e`) is queued. Older full aggregate run `53271052561` at SHA `24f2477116ae2a841b7cda3033dbb2c59019287ec87203719bd129c831b6a8a4` is still running; it predates the association-fixture and V247 harness corrections and cannot establish current release status.
- PRE-G15 was cross-checked against the complete extraction: it is inherited content-evolution lifecycle context (not a thirteenth numbered PRE work group) but remains an applicable candidate-lifecycle gate. The U10 owner row and user-report scope map now include PRE-G01–G15. PRE72-025 explicitly tracks the still-unproven cross-domain `PROPOSED → STRUCTURE_VALIDATED → ECONOMY_SIMULATED → RULE_APPROVED → WORLD_ACTIVATED → ACTIVE → DEPRECATED` lifecycle; profession/technique-specific proposal controls do not by themselves prove the complete world/faction/venue pipeline.
- Overall PRE delivery remains OPEN. Do not create the final release artifact until full aggregate regression, U03, protected dual-mode/content/relationship/save gates, all relevant production browser paths, complete source/requirement traceability and final source/artifact manifest pass on a single reconciled candidate SHA.



## PRE-FIX-REGRESSION-04 — V555 female-only main-cultivation eligibility assertion (2027-01-02)

- Expanded PRE-G15 preflight `53273777810` passed V241/V247/V203/V394/V507/V510, then failed because V555 asserted both that female-only main cultivation without a dual marker is eligible for erotic text completion and that the same case must throw.
- The domain contract is intentional: female-only main cultivation is eligible for the descriptive erotic-completion route; dual-cultivation remains a separate narrower marker and is not inferred or set by text completion.
- Replaced the contradictory stale throw assertion with an explicit does-not-throw assertion. No production mode or eligibility rule changed.
- Report: `PRE_FIX_REGRESSION_04_V555_MAIN_CULTIVATION_ELIGIBILITY_ASSERTION_2027-01-02.md`; fix commit `2530828c430bc7f9e1233519365feb67feba9f4469967142b4e732194386b993`; report commit `63c59327092da8faf3a0bd7cb2de9ad3245838f5b9565ff68f01e2aacdcb252e`.
- Status: FIX COMMITTED; fresh Linux/Windows and full aggregate verification pending.



## PRE-FIX-REGRESSION-05 — V474 unique-template clone test contract (2027-01-02)

- Expanded PRE-G15 run `53274129988` passed V203/V247/V394/V507/V510/V555, then failed because V474 still expected an AI proposal to clone a `world-unique` profession template and silently downgrade it to repeatable.
- PRE-FIX-U05/V584 intentionally rejects this with `PROFESSION_AI_UNIQUENESS_TEMPLATE_REQUIRES_HUMAN_REVIEW`; V584's fail-closed behavior is the correct current contract.
- Updated V474 to assert the same human-review rejection. No production uniqueness, profession lifecycle or AI proposal rule changed.
- Report: `PRE_FIX_REGRESSION_05_V474_UNIQUE_TEMPLATE_EXPECTATION_2027-01-02.md`; test commit `ff6221e49b6796fb4e41745628204033ae24c95cbe7d608d125f0b967bdedd66`; report commit `e26a18f111f2f6bee6e87a546ba519411510c4953975292e18ce652c471a3487`.
- Status: FIX COMMITTED; fresh Linux/Windows candidate-lifecycle and full aggregate reruns pending.


- V474 follow-up: after fixing the world-unique template expectation, the same test's source guard failed on a removed UI label. It now checks the current `AI 职业定义提案生成` header, one-click preview control, `仅预览` and `尚未写入职业库` semantics. Test-only commit `a6d637e96980acc5080128505220ff3ff2baf95e30a37a4b37fa885a796b18e7`; report addendum commit `d1aa7f325fc92dec0110a94034f7b640dca5c76a4f4718ab1e17b89ad48e66ad`. Fresh Linux/Windows reruns pending.

## PRE-FIX-REGRESSION-06 — V563 provider wording false negative (2027-01-02)

- Windows candidate-lifecycle run `53274395061` passed V203/V394/V507/V510/V555/V474/V516, then failed because V563 required the exact phrase `completionMode 是只读的文本完善路径` in both providers; Gemini uses the equivalent `completionMode 是只读文本完善路径`.
- Both provider prompts preserve read-only completionMode, female-only scope, reference examples, no mode switching and numeric/rule immutability. The test now checks these semantics without forcing identical prose.
- No provider prompt or production mode rule changed.
- Report: `PRE_FIX_REGRESSION_06_V563_PROVIDER_PROMPT_PHRASE_2027-01-02.md`; test commit `7482e827afb9f85371ef105550ed62e820cf3e15026ffbe2f18d2c95340b0dac`; report commit `1ab83d2f54401efd5beb430727cba729ee6eff7c1fc7f0be7a93e8f8ccb59a03`.
- Status: FIX COMMITTED; fresh Linux/Windows candidate-lifecycle and full aggregate reruns pending.


## PRE-FIX-REGRESSION-07 — V584 multi-template provenance source guard (2027-01-02)

- Expanded PRE-G15 run `53274567457` passed V203/V247/V394/V507/V510/V555/V474/V516/V563/V564, then failed because the panel source guard expected an obsolete `sourceId: template.id` string.
- Current UI maps each template to `sourceDefinitionId: template.id`, passes the exact template array to the domain builder, and snapshots source version/lifecycle; the domain builder writes provenance, which V584 already asserts directly.
- Updated the panel source guard to check the actual current input boundary. No production provenance code changed.
- Report: `PRE_FIX_REGRESSION_07_V584_MULTI_TEMPLATE_SOURCE_GUARD_2027-01-02.md`; test commit `6b623ada722376e2b5a253bd54c92d68a029cf2deb30766d1013b7717663d59e`; report commit `d6d91298a11b2d01ee80f7d9210185ebd68828bb0133d06e64928663c513778b`.
- Status: FIX COMMITTED; fresh Linux/Windows candidate-lifecycle and full aggregate reruns pending.


## PRE-FIX-REGRESSION-08 — V585 same-template batch fixture validity (2027-01-02)

- Expanded PRE-G15 run `53274746690` passed through V584, then failed in the V585 same-template batch case because both test descriptions were below the production minimum length.
- Replaced the two fixture descriptions with valid-length distinct professional text. The same-template batch path remains allowed; only the distinct-template path rejects repeated source IDs.
- No production validator or duplicate-source rule changed.
- Report: `PRE_FIX_REGRESSION_08_V585_SAME_TEMPLATE_BATCH_FIXTURE_2027-01-02.md`; test commit `925dd91a885a21bad056b650df1a96fb9b8422a68080634819930ceff1d09cde`; report commit `7814af4502c4bfa80629b682ec7e7609335cb17d9c54f8e0922e4871f3826e0c`.
- Status: FIX COMMITTED; fresh Linux/Windows candidate-lifecycle and full aggregate reruns pending.



## Latest continuation checkpoint — 2027-01-02 08:56:41Z

- Live API: branch `audit/pre-v20.72-final-remediation-20270101`; HEAD `aacd6a1d493ed4912bddb719a08114f3cfb5c7588439714893d14fa1ab9348a4`; repository `pushed_at=2027-01-02T08:56:41Z`. Baseline refs are unchanged.
- U06D remains closed on Linux + Windows. V247 portability fix remains verified on Linux + Windows.
- PRE-G15 matrix now runs V203/V247/V394/V507/V510/V555/V474/V516/V563/V564/V584/V585 in both fast Linux and Windows browser compatibility workflows, plus the full aggregate suite. The latest Linux fast run `53275146139` and Windows run `53275052181` are in progress. Current code checkpoint includes all test-only corrections through V585 UI guard; the latest fast workflow path-trigger metadata change is `aacd6a1...`.
- Test-only corrections discovered so far: V555 contradictory eligibility assertion; V474 obsolete unique-template and preview-heading assertions; V563 provider wording false negative; V584 obsolete multi-template source guard; V585 too-short same-template fixture text and obsolete single-template selector assertion. Corresponding PRE-FIX-REGRESSION-04 through -08 reports are committed. None changed production rules or gameplay behavior.
- Full acceptance run `53275052233` at code SHA `047cafe...` is queued behind older full aggregate run `53271052561` at pre-fix SHA `24f24771...`; the latter must not be treated as current acceptance. The new full run includes the corrected candidate tests through V585; subsequent metadata-only commits are allowed by the Windows SHA comparison allowlist.
- PRE-G15 audit report maps current AI proposal boundaries and classifies economy simulation as not applicable to current text-only candidates (all economic fields remain canonical and immutable); full world/industry/market evolution remains V20.72+ scope. PRE-G15 is not closed until the expanded matrix and full aggregate pass.
- Overall PRE delivery remains OPEN. Do not publish a final release artifact until the full suite, U03, protected dual-mode/content/relationship/save gates, production browser acceptance, requirement/unit traceability and final package manifest all pass on one reconciled candidate SHA.



## Latest continuation checkpoint — 2027-01-02 09:02:10Z

- Live API: branch `audit/pre-v20.72-final-remediation-20270101`; HEAD `0fcf63fb5c7cc499d033eb93580986c57ff15ac2c1eef0f0643e4edd43d8f8a6`; repository `pushed_at=2027-01-02T09:02:10Z`. Baseline refs remain unchanged.
- PRE-G15 current PRE AI candidate matrix PASS: Linux fast preflight `53275146139`; Windows compatibility `53275052181`. Both cover V203/V247/V394/V507/V510/V555/V474/V516/V563/V564/V584/V585 plus platform startup/build/recovery and the relevant browser paths. The test-only corrections PRE-FIX-REGRESSION-04 through -08 are committed and documented; no production rule was relaxed.
- U06D three-archetype admission browser gate PASS on Linux and Windows. Windows summary artifact `18456661276`, SHA-256 `1f7d7461ff12802978cca0fac2ccfa34661686ee3a61efcb27f6d9d37d3bc963`.
- V247 TypeScript harness portability PASS on both platforms; V247 is now part of both fast and full preflight.
- Full acceptance run `53275052233` at SHA `047cafe...` remains queued behind older full aggregate run `53271052561` at pre-fix SHA `24f24771...`; the latter is not a current candidate. Do not use its eventual failure or any older artifact as final acceptance.
- PRE-G15 is closed for current PRE candidate surfaces only. Full world-economy/industry/market evolution remains explicitly V20.72+ scope. PRE72-022/023/024/025/026, U03, custom-profession browser acceptance, full aggregate suite, final traceability and package/artifact acceptance remain OPEN.
- Resume from current live branch HEAD and the latest CI runs; do not repeat U06D or PRE-G15 candidate-matrix work unless source changes invalidate their evidence.


## PRE-FIX-REGRESSION-09 — V249 TypeScript harness runner-path portability (2027-01-02)

- Full remediation run `53275052233` passed aggregate regressions through V247, then failed before V249 playback-state assertions because the test imported TypeScript from the runner-specific absolute path `/opt/nvm/versions/node/v22.16.0/...`.
- Replaced that path with `require('typescript')` through the test's existing repository-root `createRequire` handle. This preserves the V249 executable state-machine coverage and changes no production behavior.
- This is a second independent occurrence, distinct from PRE-FIX-REGRESSION-03 (V247).
- Report: `PRE_FIX_REGRESSION_09_V249_TYPESCRIPT_HARNESS_PORTABILITY_2027-01-02.md`; test commit `2d6b8bb6d558f5aa10b21c45438b1f357be51f3b4f81910b2d608a175b06e2f0`.
- Status: FIX COMMITTED; Linux full aggregate and Windows compatibility runs `53284101278` / `53284101289` pending. PRE72-024 remains OPEN until the full protected-system and browser gates pass.


## Live continuation checkpoint — 2027-01-02 10:27Z

- Live repository API: `pushed_at=2027-01-02T10:23:45Z`; remediation branch HEAD `f6ccaae708f6446be164eca88f4b8fa4fd541834c158fc8f1162e79fa622b9e0`. This HEAD includes the V249 test repair and its issue/report documentation; source/test code tested by CI is `2d6b8bb6d558f5aa10b21c45438b1f357be51f3b4f81910b2d608a175b06e2f0`, with intervening changes limited to documentation.
- Frozen candidate baseline `a5bd44879be467be25ecdf91e20d69b201fad806b712b432cc66a679b0ca9adf` remains unchanged. Compare baseline → current HEAD: 438 commits ahead, 0 behind; 167 changed files (7,499 additions / 379 deletions): 79 docs, 52 tests, 3 CI workflow files, 32 application/config/version files (10 components, 10 domain, 10 services plus package/VERSION/vite config).
- PRE-G15 current PRE candidate-surface matrix remains PASS on Linux fast preflight `53275146139` and Windows compatibility `53275052181`; U06D three-archetype admission browser gate remains PASS on Linux and Windows. Do not repeat these unless affected code changes.
- PRE-FIX-REGRESSION-09 repaired the second independent runner-specific TypeScript absolute path, this time in `tests/v249-target-video-template-regression.test.mjs`. It now resolves project-pinned TypeScript `~5.6.3` via `require('typescript')`; no production source or gameplay semantics changed. Windows compatibility run `53284101289` at code SHA `2d6b8bb...` passed typecheck/build, Chromium production startup, IndexedDB interrupted-turn recovery, technique bootstrap, real opening/story progression, SaveBundle roundtrip + 3,600-scene recovery, and three-archetype admission approval. Summary artifact `18460452519`, digest `ab1c391b6048b065aae8aa067e89e9952d0023543e041b28caf5387eebd4940b`.
- Linux full remediation run `53284101278` passed typecheck, production build and fast PRE preflight, and is currently executing `npm test`; U03, protected dual-mode/content/relationship/archive gates and full Linux browser acceptance are still pending. The previous full run `53275052233` is obsolete (older SHA) and its V249 path failure is what PRE-FIX-REGRESSION-09 addresses.
- PRE72-022/023/024/025/026 and overall PRE delivery remain OPEN. Do not publish the final PRE artifact until full aggregate, U03, protected systems, all required browser paths, source-to-requirement/unit traceability and a single reconciled package manifest all pass.


## Live continuation checkpoint — 2027-01-02 10:35Z

- Live API: repository `pushed_at=2027-01-02T10:34:41Z`; branch `audit/pre-v20.72-final-remediation-20270101` HEAD `bec176fc91a8b65e4ed96f5d6a638b2fa461305de2159774e4c86867bfeee1e3`. The newest commit changes only the Windows CI workflow to preserve real Chromium logs; application/test source remains at tested SHA `2d6b8bb6d558f5aa10b21c45438b1f357be51f3b4f81910b2d608a175b06e2f0`.
- PRE-FIX-REGRESSION-09 remains code/test fixed; Windows browser acceptance on code SHA `2d6b8bb...` passed. A new Windows run `53285367553` at workflow-only HEAD `bec176f...` is verifying the log-retention change and will upload browser diagnostics rather than only a summary.
- Linux full remediation run `53284101278` remains in `Full existing regression suite` after passing TypeScript, production build and fast preflight; V249 is now resolved through local project TypeScript and awaits the full aggregate result. No failure has been reported yet.
- Baseline refs and candidate branch separation remain unchanged. The full acceptance run's later Windows-source check explicitly allows this workflow-only update and docs; no production or test source changed after the Linux/Windows tested SHA.
- Continue from these live runs; do not rerun already-closed PRE-G15 or U06D matrices unless affected source changes. PRE72-022/023/024/025/026, U03, remaining PRE-R traceability and final package acceptance remain open.


## Live continuation checkpoint — 2027-01-02 10:39Z

- Live API: `pushed_at=2027-01-02T10:38:03Z`; branch HEAD `2a0f8c641961c2f5282846b1ec2cc85999cce274ed3802dc7278a1934fe7e0e7`. Code/test SHA currently under Linux aggregate is `2d6b8bb6d558f5aa10b21c45438b1f357be51f3b4f81910b2d608a175b06e2f0`; intervening commits are documentation and the Windows CI log-retention workflow only.
- Windows run `53285367553` SUCCESS on workflow-only HEAD `bec176fc...`; full TypeScript/build, focused PRE-G15 candidate checks, startup/recovery, initial technique bootstrap, opening/story advancement, 3,600-scene SaveBundle roundtrip/archive recovery and all three U06D archetypes passed. New diagnostic artifact `18461560105` (8,152 bytes, SHA-256 `05019c06443c6c88a53c52369c7bf2145a5d4906508960716b8222143d4e826d`) retains six Windows Chromium logs plus summary.
- Linux full acceptance run `53284101278` remains in `Full existing regression suite` after typecheck, production build and fast preflight passed. The full suite result, U03, protected dual-mode/content/relationship/archive gates and Linux browser acceptance are still pending.
- V249 harness fix is committed and the Windows cross-platform browser run passes; do not mark PRE72-024 closed until the full Linux aggregate and protected-system suite pass.
- Overall PRE remains OPEN: PRE72-022/023/024/025/026, U03, remaining PRE-R09/R12/R13 closure evidence and complete source-to-requirement traceability still need explicit acceptance. No final artifact/release tag yet.


## Live continuation checkpoint — 2027-01-02 10:43Z

- Live API before this checkpoint commit: repository `pushed_at=2027-01-02T10:42:24Z`; branch HEAD `9bf7e6c9e8242f805203c4f87629f0aa483e761f54bae62c09176fbbb99d2298`. Latest source/test code under full CI remains `2d6b8bb6d558f5aa10b21c45438b1f357be51f3b4f81910b2d608a175b06e2f0`; subsequent changes are docs and Windows workflow diagnostic retention only.
- Linux full acceptance run `53284101278`: typecheck/build/fast preflight passed; full `npm test` still running, no failure reported yet.
- Windows run `53285367553`: SUCCESS; six Chromium diagnostics retained in artifact `18461560105` (8,152 bytes; SHA-256 `05019c06443c6c88a53c52369c7bf2145a5d4906508960716b8222143d4e826d`).
- New source audit PRE-FIX-U06E confirms the PRE-R09 direct-entry gap: A/B/C may be selected in one application, but the service approves each dimension in a separate command/transaction. The missing requirement is a multi-authority atomic direct-entry orchestrator; exact A/B/C issuer authorization must remain enforced. U06D stays closed only for standard independent approvals. Report: `PRE_FIX_U06E_PRE_R09_DIRECT_ENTRY_ATOMIC_APPROVAL_GAP_2027-01-02.md`.
- Do not implement U06E by bypassing issuer authority or by treating a C hire as automatic authority to issue A/B identity. The report contains the bounded transaction, rollback, archetype and browser acceptance contract.
- PRE72-013 / PRE-R09, PRE72-022/023/024/025/026, U03, remaining PRE-R12/R13 evidence and overall PRE release remain OPEN. Continue from the latest run and this gap audit; do not repeat U06D or PRE-G15 work.


## PRE-FIX-U06F — PRE-07 membership and C-position lifecycle tests wired into acceptance (2027-01-02)

- Confirmed twelve existing tests (V413–V436) were defined but omitted from `npm test` and the Windows preflight. Added all twelve scripts to the standard aggregate and Windows PRE acceptance.
- Coverage includes employment/membership separation, five-tier B membership policy and lifecycle, contribution/attendance receipts, five-tier C position policy, attendance promotion and professional-service contribution.
- Report: `PRE_FIX_U06F_PRE07_MEMBERSHIP_POSITION_TEST_COVERAGE_2027-01-02.md`.
- Status: FIX COMMITTED; Linux and Windows acceptance runs pending. This closes test wiring only, not direct-entry atomic A/B/C approval (PRE-FIX-U06E), nor all PRE-R09 browser/persistence requirements.


## Live continuation checkpoint — 2027-01-02 10:51Z

- Live API: repository `pushed_at=2027-01-02T10:51:03Z`; branch HEAD `7a8ef203a81a89411bbd3a459198a26e7d9d8dd0d094ebf5a7d450cc26cd7bcd`.
- PRE-FIX-U06F committed at `7a9013bb88f074378064d5a8e0adf98e7d8e083480cfefd3e84d87f4271dd113`: twelve existing PRE-07 membership/employment/position lifecycle tests (V413–V436) were defined but absent from `npm test` and Windows preflight. They are now appended to `npm test` and added to Windows preflight; no production source changed. Report: `PRE_FIX_U06F_PRE07_MEMBERSHIP_POSITION_TEST_COVERAGE_2027-01-02.md`. PRE72-015 row now correctly shows coverage wired but CI/browser evidence pending.
- New Windows run `53286850149` at code/workflow SHA `7a9013b...` is in `Prepare PRE browser contract fixtures`; new fast preflight `53286850196` at same SHA has passed typecheck/build and is running its Chromium archive/catalog E2E. New full Linux run `53286850170` is pending behind prior full run `53284101278`.
- Older full Linux run `53284101278` remains in `Full existing regression suite` (it predates U06F and therefore does not include the newly wired twelve tests); no failure reported yet. It is not final acceptance for the current HEAD.
- Windows diagnostics run `53285367553` passed at workflow-only SHA `bec176f...` and uploaded six browser logs as artifact `18461560105`; current Windows rerun will additionally execute V413–V436.
- PRE-FIX-U06E remains an independently confirmed direct-entry atomic A/B/C gap. Do not conflate U06D standard independent approvals with U06E direct-entry composite transaction. PRE72-013/R09 remains OPEN.
- Continue from these runs. Do not repeat PRE-G15 or U06D. PRE72-022/023/024/025/026, U03, U06E, U06F CI, full source-to-requirement traceability and final package acceptance remain OPEN.


## Live continuation checkpoint — 2027-01-02 10:55Z

- Live API: repository `pushed_at=2027-01-02T10:54:41Z`; branch HEAD `38c673a4bdd8187fb0ad40d9d66f879181a8b8bee6d9a22d48bf39fdddda4ecb`.
- PRE-FIX-U06F coverage wiring commit `7a9013bb...` added twelve V413–V436 membership/employment/position lifecycle tests to `npm test` and Windows preflight. The first Windows run `53286850149` passed V413 and V414, then failed at V415 source-boundary assertion because its source reader assumed LF line endings.
- PRE-FIX-U06F portability correction commit `38c673a4...` normalizes CRLF to LF in the five source readers that use newline-delimited function-boundary searches (V413/V414/V415/V419/V420); no production files or assertions were changed/weakened. Report: `PRE_FIX_U06F_PRE07_MEMBERSHIP_POSITION_TEST_COVERAGE_2027-01-02.md`.
- Windows rerun `53287417254` at current code SHA is in TypeScript/build then PRE contract preflight; Linux full run `53287417256` is pending behind old full run `53284101278`. The old full run remains in its pre-U06F aggregate and is not acceptance for current HEAD.
- Earlier fast preflight `53286850196` passed typecheck/build, focused V241/V247/PRE-G15, SaveBundle archive/catalog roundtrip, real opening/story/faction migration and U06D three-archetype browser acceptance; it predates the source-normalization-only correction.
- Continue from Windows `53287417254` and queued Linux `53287417256`; do not mark U06F closed until both run the new V413–V436 coverage successfully. PRE-FIX-U06E direct-entry atomic A/B/C remains OPEN; PRE72-013/R09 remains OPEN. Overall PRE release remains OPEN.


### PRE-FIX-U06F Windows acceptance passed

- Run `53287417254` completed SUCCESS on commit `38c673a4...`. All twelve V413–V436 tests passed on Windows after source-reader LF normalization; all six Windows Chromium E2Es passed.
- Evidence artifact: `18461234178` (8,155 bytes, SHA-256 `62c92f94021ca1ad4d3bbf7640753b3cbc5ed3dfea5cd3cc7a274135d20c8fe2`).
- U06F remains OPEN only for the Linux aggregate run `53287417256` and final PRE-R09 integration closure; no production behavior was changed by U06F.


## Live continuation checkpoint — 2027-01-02 11:01Z

- Live API: repository `pushed_at=2027-01-02T11:00:16Z`; branch HEAD `75aca5dfc462ddce0423a0fdafb0488d342d54410382e2c49ea25495e04652bb`.
- U06F Windows acceptance now PASS: run `53287417254` on code/test SHA `38c673a4...` passed all V413/V414/V415/V416/V417/V418/V419/V420/V422/V427/V428/V436 tests, plus typecheck/build, production startup, IndexedDB recovery, initial technique bootstrap, story turn, 3,600-scene SaveBundle archive and U06D three-archetype approval. Artifact `18461234178` (8,155 bytes; SHA-256 `62c92f94021ca1ad4d3bbf7640753b3cbc5ed3dfea5cd3cc7a274135d20c8fe2`).
- PRE-FIX-U06F source normalization was test-only; five LF-boundary source readers were corrected. Windows proves all twelve lifecycle tests execute and pass. Linux aggregate run `53287417256` remains pending behind old full run `53284101278`.
- Old Linux run `53284101278` is still in `Full existing regression suite` on pre-U06F code; no failure reported. It is not final acceptance for current HEAD. New full run `53287417256` will execute the now-expanded `npm test` including all twelve PRE-07 lifecycle tests after the older run clears the concurrency queue.
- PRE-FIX-U06E direct-entry atomic A/B/C remains OPEN; PRE72-013/R09 and overall PRE release remain OPEN. Continue from these exact runs; do not repeat PRE-G15 or U06D.


### PRE-FIX-U06E implementation checkpoint

- Added atomic direct-entry approval service, additive review-panel action, stale-C rollback fixture and real-browser coverage for government A/B/C and member-organization B/C. Existing independent A/B/C approval buttons and C-only venue path remain intact.
- Report updated: `PRE_FIX_U06E_PRE_R09_DIRECT_ENTRY_ATOMIC_APPROVAL_GAP_2027-01-02.md`.
- Status: implementation committed in this unit; new Linux/Windows acceptance runs pending. PRE-R09 remains OPEN until rollback, readback and cross-platform gates pass.


### PRE-FIX-U06E readback hardening

- The completed-review UI now retains the direct-entry success/error status after the application closes, while hiding the now-inapplicable action button.
- Rollback browser assertions now also verify no legacy member-ID, course Enrollment, application-fee/balance or vacancy side effects survive a failed C layer.
- Linux/Windows CI for the full U06E implementation remains pending.


### PRE-FIX-U06E V432 static guard alignment

- The first fast-preflight run after U06E implementation exposed a stale V432 source-guard count: it expected two `targetId: null` aggregate commands (single-dimension approve + reject), while U06E correctly adds a third (atomic direct-entry approve).
- Updated V432 to expect three and explicitly assert that direct entry nests existing per-dimension authority checks with stable child IDs. This is a test-contract update, not a production behavior change.
- Report updated; new fast/Windows/full acceptance runs pending.


### PRE-FIX-U06E V432 applicant-reference guard alignment

- U06E adds one new direct-entry preflight call to `resolveAdmissionApplicationApplicantCharacterId`. Updated V432 source-count expectation from three to four (helper declaration plus three approval/rejection entry points); exact per-dimension authority checks remain asserted.
