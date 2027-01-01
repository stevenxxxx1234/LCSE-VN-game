# PRE-V20.72.0 Preparatory Requirements — Complete Extraction

- Requirement matrix ID: PRE72-REQ-MATRIX-2027-01-01
- Source: “VN Simulator V20.72.0—V20.80.0 阶段详细内容扩展.docx”
- Exact PRE heading and numbered work groups: document/printed pages 17–48; the twelve numbered PRE work groups begin on p.18 and the archive/data-flow group ends on p.48.
- Page 17 contains a preceding content-evolution lifecycle passage before the PRE heading. It is retained separately below as inherited PRE content-governance context (PRE-G15), not miscounted as a thirteenth numbered PRE work group.
- Cross-stage context also reviewed: pages 1–16 (project-wide principles and architecture); page 49 introduces V20.72.0 proper and is not silently treated as a PRE requirement.
- Baseline: `a5bd44879be467be25ecdf91e20d69b201fad806b712b432cc66a679b0ca9adf`
- Remediation branch: `audit/pre-v20.72-final-remediation-20270101`
- Status: EXTRACTED / CODE TRACEABILITY IN PROGRESS.
- This matrix is a normalized atomic extraction, not a claim that any requirement is implemented.

## A. Project-wide constraints inherited by PRE (source pp. 1–16)

| ID | Mandatory constraint | Acceptance interpretation |
|---|---|---|
| PRE-G01 | VN Simulator is first a game; gameplay, world content, character growth, relationships, faction operation, economy and long-term evolution are primary | Engineering architecture must produce playable gameplay, not research scaffolding |
| PRE-G02 | LCSE is a support technology for structure recognition, constraints, task organization, transformation, verification and recovery | Do not turn game work into LCSE-only research; preserve domain gameplay |
| PRE-G03 | Do not rebuild the existing game or rewrite mature domain rules | Preserve mature service/rule implementations; make evidence-based minimal changes |
| PRE-G04 | Player and NPC should share domain rules; NPCs may propose actions but cannot bypass rules to change facts | NPC and player operations converge on authoritative domain services |
| PRE-G05 | All new content remains compatible with dual-mode rules, existing flows, numeric systems and absolute content bans | Reuse the existing policy/validators; never relax or bypass prohibitions |
| PRE-G06 | Reference games are structural/architectural inspiration only; forbidden supernatural/creature themes and other expressly prohibited content are not imported | No demons, monsters, beasts, spirit-mediumship, possession or other prohibited themes. The PRE source p.42 additionally expressly excludes puppeteers, beast tamers, animal breeding/raising, cooks and animal-derived food/material chains (including eggs/meat and related ingredients). These examples do not narrow any broader project-wide absolute ban. |
| PRE-G07 | Every stage contains real playable functionality; no empty interfaces/data-only shells | Each unit needs a complete UI-to-domain-to-persistence workflow and runnable tests |
| PRE-G08 | Numeric values, formulas, professions, items, industries and rule packs are configurable, versioned, testable and adjustable | Avoid hard-coded isolated effects; persist versions and validate values |
| PRE-G09 | AI may understand, propose, plan and narrate; authoritative world facts come from game rules and authorized execution | AI output is a candidate, not an authority or direct Store writer |
| PRE-G10 | World evolution requires real conditions, rule sources, resources, validation and lifecycle | Generated content follows explicit candidate/approval/activation states |
| PRE-G11 | Important world objects retain their own domain models even if they share identity/version/lifecycle/relationship envelopes | Do not flatten Character, Item, Building, Company, Vehicle, Market etc. into a universal data object |
| PRE-G12 | Distinguish asset legal ownership, control, custody, usage, operation, possession and equity | Ownership/control/equity graphs must not be conflated |
| PRE-G13 | World time and simulation frequencies must remain coherent; ticks record interval, ruleset version, input snapshot, random seed and result | Existing WorldClock/WorldTick/Scheduler/LOD semantics must not be broken |
| PRE-G14 | Version/package version, roadmap stage, feature status and baseline hash are separate facts | Never infer stage acceptance from package version alone |
| PRE-G15 | AI-generated game content must pass a staged Content Evolution Pipeline; AI cannot write new professions, skills, items or other authoritative world facts directly | `PROPOSED → STRUCTURE_VALIDATED → ECONOMY_SIMULATED → RULE_APPROVED → WORLD_ACTIVATED → ACTIVE → DEPRECATED`; AI may propose descriptions/names/background/design/narrative, while eligibility, production recipes, skill effects, prices, resource needs and execution rules come from validated game configuration. This is inherited context from p.17 before the PRE heading, not a thirteenth numbered PRE work group. |

## B. PRE stage requirements — atomic closure matrix (source pp. 17–48)

### PRE-R01 — Unified technique family taxonomy and template

1. One common technique template carries: technique name; category and subcategory; effect definition; active/passive skill and/or state effects; complete numeric values; detailed description.
2. Technique families:
   - Main cultivation method: pure state only; increases own cultivation progress; never grants combat/attack skills.
   - Spiritual cultivation method: pure state only; increases spiritual cultivation.
   - Offensive/killing technique: elemental-energy, physical, or mental damage branches; active combat skill.
   - Movement/body technique: passive skill only, no active skill.
   - Defense technique: body, mental, or elemental-energy defense branches; passive skill only, no active skill.
   - Auxiliary technique: amplification, escape/movement, dual-cultivation, insight, longevity branches.
   - Secret art: amplification, escape/movement, dual-cultivation, insight, longevity, aptitude enhancement, and burst/finisher branches.
3. Effects have two structural classes: pure-state (no skill) and skill-bearing. A skill-bearing technique may provide either an active skill or a passive skill, never both on the same technique; it may additionally provide pure states.
4. Pure states include cultivation base multiplier, spiritual cultivation multiplier, dual-cultivation additional base multiplier, combat attribute amplification, aptitude improvement and lifespan extension.
5. Technique grade has twelve tiers; quality has five tiers: white, blue, yellow, purple, red.
6. Family rules are enforced at domain level, not merely hidden or disabled in the UI.

**Closure proof:** template contract tests for every family/subfamily, numeric schema validation, skill-vs-state invariant tests, UI authoring and persisted readback.

### PRE-R02 — Complete configurable numeric system

1. Build complete reusable numerical calculation templates for cultivation, spiritual cultivation, movement, offense, defense, auxiliary and secret-art families.
2. Include rarity/quality-dependent numeric ranges and effects; grade, attributes and family must influence valid bounded values.
3. Generated techniques must have functional numeric effects, not names/descriptions over empty effect payloads.
4. AI may propose descriptions and candidate data; numeric formulas/ranges and executable effects are validated by deterministic game configuration/rules.
5. Descriptions must match the real effect and support relevant scene contexts (cultivation, combat, dual-cultivation, etc.) without crossing scene categories.

**Closure proof:** family × subfamily × grade × quality matrix, range/boundary tests, formula tests, and runtime effect tests.

### PRE-R03 — Technique operation tier, mastery and progression algorithm

1. Learning a technique is not gated by the character already reaching the technique's maximum tier. A higher-tier technique may be learned from entry level and operated up to the character's own cultivation tier.
2. A character's current cultivation tier is the hard ceiling for a cultivation technique's operation tier. A tier-3 character learning a tier-7 technique starts at operation tier 1 and cannot operate above tier 3.
3. Initial progression growth is based on: fixed base comprehension value; difference between character cultivation tier and current operation tier; training time; and, for skill-bearing techniques, number of successful skill uses.
4. Each tier has four mastery stages: 初境、中境、后境、大圆满. When operation tier equals character cultivation tier, an additional 超然境 is available and grants a substantial effect improvement.
5. When the character advances to a higher cultivation tier, the technique's operation ceiling can rise accordingly.
6. Spiritual cultivation and mental attack/defense techniques use the character's spiritual tier as their ceiling and corresponding tier-difference calculation; other progression logic is shared.
7. The source gives an example of a 20% progression-speed bonus per tier of difference (two-tier difference = 40%); any final formula must be calibrated against the current numeric system, documented and tested rather than applied blindly.
8. All relevant formulas are complete, deterministic, configurable/versioned and persisted.

**Closure proof:** algorithm spec, property/boundary tests, save/load roundtrip and gameplay progression test.

### PRE-R04 — Canonical technique library and complete authoring workflow

1. One unified library owns all techniques, including faction inheritance techniques. The player can add, delete, edit and manage all entries.
2. A faction may select an existing canonical library entry, or open the same library directly from its technique-add flow. Faction catalogs reference canonical IDs rather than keeping incomplete duplicate technique definitions.
3. Manual template editing is supported.
4. One-click completion accepts basic template fields and descriptions, then returns a reviewable/editable completed candidate.
5. One-click completion supports a single template and batch completion of multiple templates.
6. Ordinary techniques use the normal/story generation path and must not receive unnecessary erotic prose.
7. Female-only flag is a broad eligibility attribute. Eligible female-only definitions expose the separate “情爱模式完善” route only where the category permits it.
8. Dual-cultivation female technique examples and ordinary female-only technique examples are separately maintained, editable and reusable references; AI should produce varied candidates based on the current template, not copy examples verbatim.
9. A completed definition is not authoritative until validated and explicitly saved/activated through the existing game workflow.

**Closure proof:** single/batch editor UI tests, mode dispatch tests, editable candidate tests, policy tests, canonical catalog persistence tests.

### PRE-R05 — Female-only and dual-cultivation technique semantic boundaries

1. Any dual-cultivation mark necessarily implies the female-only mark. Dual-cultivation techniques are female-only.
2. Female-only techniques without dual-cultivation mark can include combat categories such as movement, offense and defense; only female characters may learn/use them. They do not apply in dual-cultivation scenes.
3. Dual-cultivation techniques may only be:
   - a female-only main cultivation method with dual-cultivation mark;
   - an auxiliary technique's dual-cultivation branch;
   - a secret art's dual-cultivation branch.
4. A dual-marked female main cultivation method remains a main cultivation method: pure-state only, with no active or passive skill. It increases own cultivation in normal practice and adds a separate dual-cultivation base multiplier in dual-cultivation scenes.
5. Dual-marked auxiliary/secret-art techniques may provide active OR passive dual-cultivation skills (not both on one technique) and/or dual-scene state effects.
6. All dual-marked effects apply only in the dual-cultivation scene. They must never become combat or enemy-targeting effects.
7. Dual-cultivation skills/state increase the shared dual-cultivation progression multiplier for the participating man and woman; they do not target another woman.
8. No technique may place erotic/sexual attraction or desire as a combat attack. This applies even to female-only techniques without dual mark.
9. Ordinary techniques cannot carry dual mark and cannot be used in dual-cultivation scenes.
10. Only female NPCs may discover dual-cultivation branches. Female insight into main cultivation auto-generates a female-only dual-marked main method. Female auxiliary/secret-art insight exposes dual-cultivation branch options and uses the erotic-mode generation path. Male NPCs and male protagonist must never be offered dual-cultivation branches.
11. Female NPC faction/world/shop-generated techniques follow the same category/mark rules: eligible female main cultivation, auxiliary dual branch and secret-art dual branch use the erotic path and female dual examples; other female-only combat/non-dual branches use ordinary path and ordinary female examples.
12. All generation obeys the absolute content ban and existing dual-mode validator; the generation route does not grant permission to violate any ban.

**Closure proof:** domain invariants; male/female candidate matrix; combat-vs-dual scene isolation tests; generated content policy tests; female NPC insight integration tests.

### PRE-R06 — Dual-cultivation gameplay round and skill selection

1. Preserve the existing erotic-mode entry and shortcut: select one or more female NPCs, use the existing lower-left erotic interaction shortcut, choose the existing “双修” entry. Do not replace or alter the established interaction entrance or ordinary erotic-scene progression.
2. The dual-cultivation panel supports interaction text, one or more female NPC participants, per-participant selection of one or more learned dual-cultivation skills, and a duration in hours/days/months/years.
3. A round is protagonist (male) plus one or more female NPCs. Every selected female skill targets only the male protagonist. Female-to-female erotic/dual skill application is prohibited.
4. The dual-cultivation scene text uses the actual selected skill(s), the NPC who uses each skill and the corresponding effect description. Ordinary erotic scenes that are not dual-cultivation must not automatically mention or invoke these skills.
5. For the male protagonist, the dual-cultivation increase considers: average charm of all participating women (tiered bonus; below 70 gives no bonus; 70–80 +20%; 80–90 +30%; 90–100 +40%; 100–110 +50%; above 110 +70%); female main-method dual multiplier; sum of selected skill multipliers; round duration; and the protagonist's base cultivation rate, aptitude multiplier, main-method multiplier, operation tier and mastery.
6. For each female participant, increase considers: male protagonist charm; that female's main-method dual multiplier; her own selected skill multiplier sum; duration; and her own base cultivation rate, aptitude, main-method cultivation multiplier, operation tier and mastery.
7. Charm >100 has the pre-existing female-specific equipment prerequisite described by the source; preserve that existing mechanism and do not rewrite it.
8. All calculations are deterministic and separately auditable per participant; scene settlement and character state updates are atomic/readable/recoverable.

**Closure proof:** actual browser round flow with multiple female NPCs, per-NPC skill picker, skill target isolation, time input, narrative prompt inclusion, numerical settlement, readback and save/load.

### PRE-R07 — Female-only item/equipment/ability/technique interaction gate

Any item/equipment/ability/technique explicitly carrying a female-only marker can only be learned, used, drunk, equipped or otherwise interacted with by a female character. Enforcement is in authoritative domain services and applies to UI, imports, generation, NPCs, saves and runtime execution.

**Closure proof:** positive/negative tests across learn/use/drink/equip and NPC/player routes; migration/readback checks.

### PRE-R08 — Faction admission eligibility completeness

1. Faction admission requirements must support both cultivation professions and non-cultivation professions.
2. Where a profession is required, the rule can specify profession identity and required career/profession grade.
3. Profession eligibility is a real validated rule, not an arbitrary UI label or non-functional field.

**Closure proof:** editor UI, rule validation, applicant evaluation, review/approval, persistence and tests for both profession categories.

### PRE-R09 — Faction entry, membership and employment are three distinct layers

1. Territorial sovereign factions (e.g. a state or a faction with independent territory) expose three independently governed layers:
   - territorial resident/citizen identity;
   - aggregate faction membership (political/organizational members);
   - operational employment/position (from senior management to cleaning).
2. These layers are not necessarily sequential. A qualified candidate accepted directly into an operational position may complete the required layers in one transaction, with an explicit decision about changing territory/nationality or retaining multiple affiliations.
3. Initial world setup may explicitly bind a character to the relevant territory/faction population.
4. Non-territorial member organizations (e.g. associations, clubs, schools, trade groups) have aggregate membership and operational employment, but no territorial nationality layer.
5. Employment-only organizations with no membership/consumer/student aggregate have only the employment layer; do not invent membership.
6. Aggregate membership uses a configurable five-tier model. Criteria and labels are organization-specific (e.g. school admission/achievement, commercial membership spending, association contribution).
7. Operational positions use a distinct five-tier position model. Position rank, contribution and seniority interact; do not force every senior manager to start at the lowest member tier.
8. Membership contribution/rank and employment position/rank remain distinct, with clear application, admission, employment and lifecycle operations.
9. NPCs always obey normal gates. The exceptional application path is protagonist-only (PRE-R10).

**Closure proof:** three organization archetype fixtures (territorial faction, non-territorial membership organization, employment-only company/bar), application/approval/employment E2E, identity selection, NPC gate and persistence tests.

### PRE-R10 — Protagonist-only exceptional application and multi-round profession interview (source pp. 44–46)

1. Ordinary A/B/C faction admission and job application remain distinct. A protagonist may apply directly to a C-layer open job without first obtaining B-layer membership, but ordinary job skill, tier, interview, salary and employer-funding gates remain in force.
2. Add a “破格应聘” entry beside ordinary application, available only to the player protagonist. It supports a custom requested profession and relevant details when no matching open job exists or ordinary profession/entry requirements are not met. This exception is not available to NPCs.
3. The exceptional application captures requested profession, desired duties, career/skill experience, relevant background and other evidence. It must not fabricate a job definition or contract before interview acceptance.
4. Start an interview event with up to three actual faction interviewers selected from existing faction members/roles and relevant organizational needs. Display each interviewer's identity, current relationship value and profession-match assessment; never invent interviewer characters.
5. Each interview round has a collapsible/expandable event panel showing interviewer relationship, profession match, current round result and narrative “inner thoughts”. Inner-thought text is a narrative projection only; it must not silently write NPC memory or override authoritative character state.
6. The player can submit a strategy for the round. The strategy supports a general response and optional item/research-work offering, money/investment, and (only when eligible female NPC interviewer(s) are selected) an erotic-interaction branch. AI plus deterministic rules assess whether the strategy is logical, causal, role-relevant and targeted to the interviewers' known facts. Inventory items, money, targets, eligibility and numeric effects must be validated from authoritative game state; AI must not directly assign relationship or pass scores.
7. Strategy assessment must finish before scene text generation begins. Only after the system accepts the strategy may it enter the existing Story or Erotic scene flow. The erotic branch remains subject to the global content ban, female-only restrictions and existing dual-mode boundary; it must not create separate characters or relationship stores.
8. After the scene completes, asynchronously update the interview event panel with the resulting relationship values, profession-match values, narrative interviewer reactions and round pass/fail state. The panel remains viewable and can be collapsed/expanded while the player continues other actions.
9. Interview pass policy is deterministic and versioned: with one interviewer, pass if relationship >= 50 OR profession match >= 70. With two, either interviewer meeting either threshold is sufficient. With three, rank interviewers by relationship and apply the same test to the top two. If neither of the top two individually passes, compute the mean of their relationship and profession-match scores and apply the calibrated combined threshold; V1 uses combined mean >= 60. The current V1 implementation maps signed relationship (-100..100) to 0..100, averages the top-two relationship values, then averages that normalized value with profession match; this threshold is versioned and covered by V457 boundary tests.
10. The process allows at most seven rounds. After a pass, the protagonist may confirm acceptance immediately or continue interviewing to improve the result. After seven unsuccessful rounds, the application fails. On confirmation, an authoritative transaction creates the protagonist's faction membership/appointment and employment contract; salary must stay within the validated profession/faction salary range and be derived from verified interview results, never an AI-invented amount.
11. An accepted exceptional appointment may bypass ordinary entry thresholds only for this protagonist and this accepted appointment. It must not mutate global faction eligibility rules. NPCs continue to obey ordinary admission and profession requirements. Failed or cancelled interviews must not create membership, employment, salary payments or partial contracts.

**Current code coverage:** V446–V466 already implement the ordinary C-layer job interview: three candidate drafts, 1–3 interviewer selection/materialization, strategy locking and AI+rule assessment, item/cash/eligible-affection branches, Story/Erotic scene dispatch, asynchronous round results, up to seven rounds, threshold compensation, job-bound salary quotes and acceptance. V540 adds browser acceptance for salary acceptance and proves it does not auto-hire. These existing units must be reused, not reimplemented.

**Remaining closure proof:** add the separate protagonist-only “破格应聘” path for a custom requested profession when no matching ordinary opening exists or normal entry criteria are not met; bind that custom request to the existing interview pipeline without requiring a pre-existing `jobOpeningId`; on acceptance, create the custom appointment/contract transactionally for the protagonist only. Ordinary NPC admission and hiring gates must remain unchanged. Add NPC rejection, custom salary bounds, transaction rollback, and browser acceptance.

### PRE-R11 — Organization hierarchy, regional branches, control and equity

1. Model multilevel organization structures: headquarters, branches in multiple territories, lower branches, subsidiary companies/institutions and affiliated entities.
2. Each relationship records its actual semantics: administrative control/command, subordination, ownership/equity, share percentage, benefit/interest or other explicit relationship.
3. Where an upper organization commands a lower branch, the command/obedience relation is represented; where it only owns equity, ownership percentage and control rights are distinct.
4. Use one player-facing merged category for “下属公司/机构/势力”; do not maintain overlapping “branch company/institution” and “subsidiary” taxonomies where they represent the same requested child entity.
5. Replace inappropriate “父/子组织” wording in UI with “上位势力/总势力”, “下属分支” and the unified “下属公司/机构/势力”.
6. Internal persisted IDs may remain compatible; migrate/display labels without breaking old saves or relationship identity.
7. Region affiliation is distinct from branch/ownership affiliation.

**Closure proof:** multilevel graph tests, control-vs-equity semantics, legacy save migration, editor roundtrip and UI terminology scan.

### PRE-R12 — Profession catalog and complete profession systems

1. A unified profession management/editor library manages all profession definitions and profession skill definitions; supports create, edit, delete, classification and one-click completion.
2. Profession categories include cultivation professions (12 tiers) and life professions (five tiers: 初级、中级、高级、专业级、职业级).
3. Profession template supports gender eligibility, relevant aptitude, entry conditions, tier, career progression/transfer routes, profession skill tree, profession skill catalog and related books/courses/facilities/learning paths.
4. A female-only profession is an ordinary profession definition with explicit female gender eligibility and a “女性专属职业” marker. It is not a separate replacement panel/category.
5. Names containing “女性/女” must have explicit female-only eligibility; non-female characters cannot enter or perform the profession.
6. A profession may have a “私人专属” contract marker, one defined service target and contract linkage. For a private female assistant, only a female applicant qualifies; the contract explicitly identifies the protagonist/service recipient. Service relationship may degrade with relationship score; below 0, the service provider may voluntarily leave.
7. A protagonist-unique profession/ability is globally unique when explicitly configured: only protagonist can enter/possess it, and no other world character may possess the same unique capability.
8. Profession one-click completion supports ordinary path and, for eligible female-only erotic professions, a distinct “情爱模式完善” path using editable “女性情爱专属职业范例”. Ordinary female-only professions use ordinary path and female-only profession marker without erotic prose.
9. Single and batch completion are supported; completed definitions remain editable and can be added/deleted.
10. Profession systems may be supplied by initial world factions, evolve as the world progresses, or be player-authored; all definitions are managed in the canonical profession library.
11. Female-only world-generated professions are classified by actual function: non-erotic roles (e.g. female nurse/assistant/security) use ordinary path; erotic venue roles (e.g. nightclub dancer) use erotic path and examples. Both obey absolute content prohibitions.
12. A complete profession system connects profession, profession skills, career progression, books, learning, facilities, qualifications, entry requirements and runtime use; do not deliver a profession name with empty or disconnected systems. Explicit p.42 exclusions apply: do not generate prohibited animal/animal-product industries or professions such as animal breeding, beast taming, puppetry or cooking; preserve the broader global content policy.
13. Multi-template completion means selecting multiple distinct source templates in one operation and producing one or more proposals for each selected template. Repeating one source template N times is not a substitute for multi-template completion. Each result must retain an exact source-template/version mapping and be individually reviewable.
14. Initial-world faction and venue definitions may provide profession systems; world progression must be able to propose new profession systems from authoritative faction/venue descriptions, facilities, roles and scene context. Generated female-only professions must be classified by validated function and explicit gender eligibility, not name heuristics alone.
15. World-generated ordinary female-only professions use the ordinary text route; only eligible female-only erotic-role candidates use the editable female-erotic-reference route. All generated definitions enter the PRE-G15 proposal/validation lifecycle and canonical profession library; AI cannot directly activate a world profession or write authoritative numeric mechanics.
16. The profession runtime/library must connect generated definitions to actual skill nodes, progression, qualifications, books/courses/facilities, entry requirements, job profiles and salary policies. Every generated system must be structurally complete and executable through existing validated game mechanisms, not a decorative name/description record.

**Closure proof:** profession editor single/batch E2E, gender eligibility, uniqueness, AI candidate review, skills/qualification/book/course/facility references, save/load and NPC/player runtime tests.

### PRE-R13 — Complete multi-round employment interview and hiring workflow

1. Clicking “应聘” opens a real interview panel and starts a staged workflow.
2. Stage 1: player supplies interviewer selection strategy; the system/AI proposes three relevant interviewer characters based on organization business and profile. Each has a full character profile.
3. Stage 2: player can select one, two or three interviewers, inspect their character profiles, lock/unlock selection, and confirm.
4. Interview strategy has a main text input. It also supports optional item investment (research/work sample or gift) and money input (bribe, capital contribution or investment). When item/money is supplied, each has its own strategy explanation field; otherwise the main strategy remains one unified field.
5. If selected interviewers include female NPCs, the panel may expose erotic-interaction strategy branches per female interviewer. Each branch must be explicitly locked; the normal route remains story mode unless an erotic branch is intentionally locked.
6. If an erotic branch is locked, only selected female interviewers become erotic interaction targets; all dual-mode restrictions remain in force.
7. On strategy confirmation, first perform asynchronous evaluation of text logic and numeric evidence; do not immediately generate the interview scene. Evaluate targeted relevance to interviewer profile, role fit, interviewer relationship, items and money.
8. After evaluation, advance the actual scene through the existing story or erotic interaction pipeline, preserving the existing scene, world update and status-card flows.
9. Only after the scene workflow completes, asynchronously generate the interview event panel: each interviewer's current relationship, internal thoughts, profession fit and whether the interview passed.
10. Passing rule: any selected interviewer with relationship ≥50 OR profession fit ≥70 can independently satisfy the threshold. For two interviewers, if neither independently passes, combine their relationship scores by average and evaluate against the completed fit rule. For three interviewers, evaluate the two highest-relationship interviewers using the documented combined rule. Final thresholds/formula must be deterministic, documented and tested.
11. If not passed, player may continue to another round. Maximum seven rounds; after the seventh failed round, the event fails and ends.
12. Player may end early once passed or continue up to seven rounds to improve final negotiation.
13. Final salary is adjusted within the profession's salary band based on the final interview result; formula is documented/configurable and must not exceed salary bounds.
14. Successful event requires explicit player confirmation; then authoritative membership/hire transaction executes and reads back.
15. Panel can collapse while the main scene remains visible and can be reopened as needed.

**Closure proof:** browser-driven interview for 1/2/3 interviewers, normal vs erotic path, item/money branches, evaluation-before-narrative ordering, multi-round threshold boundaries, max-seven rule, salary bounds and confirmed hire persistence.

### PRE-R14 — Long-span story cruise

1. Player can select a long time span (years/decades) and provide a narrative instruction.
2. System produces a time-span summary based on protagonist, character relationships, world environment, major events and player instruction; it reports what the protagonist did and what happened.
3. World and NPC simulation advance in the same time span, not merely a text-only summary.
4. Cruise is a story-mode entry. Story mode is not forbidden from depicting ordinary heterosexual dating/relationship progression with female NPCs. Erotic interaction remains a separate specialized entry.
5. Preserve dual-mode rules and all absolute content bans during cruise.

**Closure proof:** real WorldTick/WorldScheduler integration for 360/3,600-day spans, deterministic time progression, concrete NPC actions, story output and save/readback.

### PRE-R15 — Complete append-only scene history archive and retrieval

1. Each complete scene/turn is stored as append-only chunks, including world ID, scene ID, turn sequence, participants, world time, fact provenance and content integrity hash.
2. Current authoritative world state stores current character/relationship/organization/goal/task/NPC bounded-memory/timeline projections plus evidence references; it must not embed all historical scene prose in every turn.
3. History is retrieved on demand by segment ID, character ID, world time or evidence reference, with pagination.
4. Each world has an independent Archive Generation.
5. TurnTransaction snapshot stores archive generation and cursor; normal rollback restores the prior cursor rather than rewriting all historical prose.
6. New-world initialization atomically switches archive generation; failure restores the previous generation pointer.
7. World slots store immutable local archive references; independent export packages the full archive.
8. NPC/world execution uses only necessary structured state, bounded memory summaries and evidence references, not all historical text for every NPC or turn.
9. All scene history remains retrievable and traceable without forcing every world tick to load the entire archive.

**Closure proof:** append-only ordering/hash tests, pagination/readback, rollback cursor, atomic generation swap/recovery, export/import and multi-world isolation.



## B.1 Historical PRE-01…PRE-12 crosswalk to atomic requirements

The original source pages 17–48 contain twelve numbered work groups. They are normalized below into fifteen atomic requirements so that distinct semantics are not hidden inside a single broad checkbox. This crosswalk preserves the historical engineering IDs and prevents duplicate re-implementation.

| Historical unit | Atomic requirement owner(s) | Boundary note |
|---|---|---|
| PRE-01 technique taxonomy/templates | PRE-R01, PRE-R02 | Taxonomy/skill-state invariants and numerical family matrix are separate closure proofs. |
| PRE-02 technique progression/mastery | PRE-R03 | Keep the cultivation-tier and spiritual-tier ceilings distinct. |
| PRE-03 canonical technique library/editor | PRE-R04, PRE-R05 | Library/editor workflow and female/dual semantic constraints are coupled but separately testable. |
| PRE-04 dual-cultivation gameplay | PRE-R06 | Preserve the existing erotic-mode shortcut, scene dispatcher and ordinary erotic-scene behavior. |
| PRE-05 female-only item/equipment/ability gate | PRE-R07 | One authoritative eligibility gate across player/NPC, UI/import/runtime/save. |
| PRE-06 admission eligibility vs profession eligibility | PRE-R08 | Profession identity and grade are admission conditions, not invented profession membership. |
| PRE-07 A/B/C territorial/member/employment graph | PRE-R09 | Three organization archetypes and their distinct identity layers. |
| PRE-08 organization hierarchy/control/equity | PRE-R11 | Preserve regional affiliation separately from command and equity. |
| PRE-09 profession catalog and resource prerequisites | PRE-R12 | Profession definition, skill, qualification, course, book, facility and learning paths. |
| PRE-10 player interview and hiring | PRE-R10, PRE-R13 | Protagonist-only exception and complete multi-round interview/hire are distinct requirements. |
| PRE-11 long-span cruise | PRE-R14 | Cruise is story mode; ordinary heterosexual relationship progression remains possible under existing rules. |
| PRE-12 archive and target data flow | PRE-R15 | Append-only archive, cursor rollback, generation switch, retrieval and export/import. |

PRE-R01…PRE-R15 are the complete normalized requirement groups extracted from the original printed pages 17–48. They do not assert that the implementation already satisfies them. The separate live code traceability must attach each atomic requirement to concrete source paths, authoritative call chains, persistence/readback, tests and runtime proof.

## B.2 Exact source-page anchors

The following page map was checked against the original Library DOCX (document pages and printed page labels 17–48). It is an index into the source, not a substitute for the complete requirement text above.

| Atomic requirement | Original source pages | Primary source content |
|---|---:|---|
| PRE-R01 | 18–19 | Technique families, common template, skill-bearing vs pure-state effects, twelve grades/five qualities |
| PRE-R02 | 20 | Numerical templates for cultivation, spiritual cultivation, combat, movement, auxiliary and secret-art effects |
| PRE-R03 | 20–21 | Operation-tier ceiling, comprehension, tier difference, training time, skill uses, four mastery stages plus transcendent mastery |
| PRE-R04 | 21–23, 27–29 | Canonical library, add/edit/delete, manual and AI single/batch completion, editable examples, world/faction/insight/shop generation |
| PRE-R05 | 23–30 | Female-only vs dual mark, permitted categories, story vs erotic generation routes, skill/state semantics, combat/dual scene isolation |
| PRE-R06 | 31–34 | Existing erotic shortcut preservation, multi-female dual round, per-NPC skill choice, skill targeting, narrative and numeric settlement |
| PRE-R07 | 34 | Female-marked items/equipment/abilities/techniques are female-only at interaction/use/learn/equip boundaries |
| PRE-R08 | 34–35 | Faction admission criteria include cultivation and non-cultivation profession identity and grade |
| PRE-R09 | 34–36 | Territorial resident/citizen, aggregate faction membership and operational employment; three organization archetypes and five-tier models |
| PRE-R10 | 46–47 | Protagonist-only “破格应聘”; normal NPC admission rules remain strict |
| PRE-R11 | 36–37 | Multilevel regional branches, upper/lower organization relations, command/control vs equity/ownership semantics |
| PRE-R12 | 37–41 | Unified profession and profession-skill library, profession tiers, gender/private/unique roles, AI completion/examples and complete profession learning ecosystem |
| PRE-R13 | 42–46 | Interviewer generation/selection, strategy/item/money/erotic branches, evaluate-before-narrative, up to seven rounds, salary and confirmed hire |
| PRE-R14 | 47 | Long-span story cruise, world/NPC synchronization and preserved story-mode relationship boundaries |
| PRE-R15 | 47–48 | Append-only scene archive, Archive Generation, cursor rollback, atomic generation switch, retrieval and export |

The source section's numbered headings are historical groups 1–12; the table above records the finer atomic split. Requirements outside printed pages 17–48 (for example the later per-NPC activity timeline UI) are deliberately classified separately rather than silently added to PRE.

## C. Cross-stage boundary: do not misclassify V20.72.0+ work as PRE

1. Page 49 onward begins “第三部分：V20.72.0 — NPC 社会与组织行为”. The “人物活动时间线” panel's ongoing per-interval activity/location update requirement is stated at this boundary.
2. The user's reported timeline naming and NPC location defects are retained in the issue register. During code audit, distinguish (a) any already-existing PRE-11 activity/location projection contract from (b) the new V20.72.0/V20.73.0 timeline feature. Fix a demonstrated regression/placeholder within existing PRE scope if safe; do not claim the full V20.72 timeline feature is PRE-complete.
3. V20.72.0–V20.80.0 future roadmap items (full WorldEvolutionEngine, map, strategic map, travel, warfare/governance, market/production, population/society, ecology/resources) are not included in PRE acceptance unless explicitly listed in the PRE section above.

## D. Canonical engineering-unit ownership map

This is the single authoritative mapping for this remediation. It reconciles the earlier inconsistent PRE-FIX-U ownership tables: no unit may be assigned a different primary scope in another project document. Historical PRE-01…PRE-12 IDs remain acceptance/history labels, not a second set of implementation owners.

| Unit ID | Primary responsibility / requirement ownership | Existing unit reuse and dependencies | Closure evidence |
|---|---|---|---|
| PRE-FIX-U01 | Technique taxonomy, schema, localization, numeric family templates, operation-tier/mastery algorithms and skill/state projection (PRE-R01–R03; PRE72-001/002/005) | Reuse PRE-01/PRE-02 and existing technique/ability rules; do not create parallel skill stores or combat-slot projections | Full family × subfamily × grade × quality matrix; Chinese labels; formula/boundary tests; correct active/passive/state projection; save/readback |
| PRE-FIX-U02 | Canonical technique editor authoring, direct single/batch AI completion, female-only/dual-mark authoring routes, example isolation and candidate lifecycle (PRE-R04–R05; PRE72-003/004; applicable PRE-G15) | Reuse PRE-03 canonical library, existing prompt dispatch, mode validator and content policy; U04 owns faction legacy canonicalization | Editor-driven candidate generation, editable review, ordinary-vs-erotic route matrix, category/mark invariants, policy checks and explicit candidate→validation→activation boundaries |
| PRE-FIX-U03 | Technique bootstrap/grant, insight issuance, character-scoped learned dual-skill discoverability and per-participant dual-round selection (PRE-R06 plus relevant R04/R05 generation handoff; PRE72-006/008/009) | Reuse existing Character.skills and DualCultivationSceneDialog; U03's committed book issuance/mode-selector work is already present and must not be repeated | Exact definition/version and book inventory readback; each participant's skill picker; correct male-only target; multi-participant browser E2E; save/load |
| PRE-FIX-U04 | Faction-generated technique canonicalization, legacy catalog migration, edit/delete/unlist and reference integrity (PRE-R04 faction/world generation; PRE72-007; applicable PRE-G15) | Reuse U01/U02 canonical schema and PRE-03 library; no duplicate faction-local technique definition store | Generated faction techniques normalized into canonical library; candidate approval/activation state respected; reference-aware delete lifecycle; old-save migration and browser roundtrip |
| PRE-FIX-U05 | Unified profession definition/skill library, gender eligibility, ordinary/erotic single/batch AI completion and profession ecosystem references (PRE-R12; PRE72-010/011; applicable PRE-G15) | Reuse PRE-09 catalog/qualification/course/book/tool/facility foundations; female-only remains an attribute on a profession definition, not a replacement panel | Create/edit/delete and completion E2E; gender/private/unique constraints; skills, qualifications, books, courses, facilities, staged candidate approval and save/readback |
| PRE-FIX-U06 | Faction admission/membership/employment application integration, territorial identity choice, protagonist-only exceptional application and interview/hire flow (PRE-R08–R10, PRE-R13; PRE72-012–015, PRE72-026; PRE72-030 merged alias) | Reuse PRE-06/PRE-07/PRE-10 services and authoritative hire path; do not create a second application or hire writer; custom profession request is an application-scoped C-layer subflow owned here, not a second interview engine | Three archetype application/approval/hire evidence (territorial, member organization, employment-only bar/company); normal vs protagonist exception; NPC rejection; custom role only when no ordinary eligible C opening exists; revalidate at interview, salary acceptance and approval; interview 1/2/3 interviewers and seven-round limits; transaction/readback |
| PRE-FIX-U07 | Organization hierarchy presentation and relationship semantics (PRE-R11; PRE72-016) | Reuse PRE-08 graph identity/control/equity; preserve IDs and legacy saves | Whole-UI terminology scan; merged child-entity presentation; multilevel branch/control/equity tests; migration and readback |
| PRE-FIX-U08 | Cross-stage NPC/faction scene-context consistency, first-appearance gender/description behavior, female-exemplar opt-in and location/timeline scope audit (PRE72-017/018 and CROSS-STAGE-001–003) | Explicitly outside PRE-R01–R15 unless an existing PRE contract regression is proven; do not make full V20.72 timeline UI a PRE gate | Source-scope classification; grounded faction/location/role/relationship prompt context; female-only exemplar filtering; no exemplar leakage to protagonist/non-female NPCs; preserve existing NPC materialization |
| PRE-FIX-U09 | Fish Audio-only 1700/1710/1720-second timeout alignment and timeout diagnostics (PRE72-019–021; supplemental user requirement, not source pp.17–48) | Reuse existing provider adapter and proxy; Fish-specific only; U09 is already committed and targeted tests passed | Client/automatic/manual/proxy tests; timeout text; other-provider non-regression; live upstream latency remains external |
| PRE-FIX-U10 | Cross-unit integration, PRE-R01–R15 traceability, full playable acceptance and final artifact assembly (PRE-G01–G15 and all applicable PRE-R) | Depends on U01–U07; records U08/U09 as separately scoped items; reuses PRE-01…PRE-12 evidence without assuming it proves new remediation | Full source-to-requirement matrix; production build; cold start/new game/normal turn/world time/save/recovery; targeted feature E2E; protected-system regression; candidate lifecycle checks; complete source/test/artifact manifest |

**Already accepted historical units that must not be rebuilt by default:** PRE-05 is the primary existing owner for PRE-R07; PRE-06 for the profession eligibility foundation in PRE-R08; PRE-07 for the A/B/C identity graph in PRE-R09; PRE-11 for the existing cruise scope in PRE-R14; PRE-12 for archive infrastructure in PRE-R15. U06/U10 may close demonstrated integration gaps but must reuse those authoritative implementations.

**Remediation code checkpoints (not unit acceptance; refreshed 2027-01-01):** U03's insight/technique/book work, V573 time-zero library-grant service and CharacterScreen selection flow, and V574–V577 snapshot/reference corrections are committed on the remediation branch. U06's V586–V589 player-only custom-profession request, salary reference, ordinary-job revalidation and existing interview/salary flow reuse are committed; V593 additionally closes an authoritative C-layer approval bypass that previously allowed the current protagonist to be hired without a completed player interview and salary acceptance. V593 adds a rollback/vacancy/contract regression in V432. The three archetype UI→A/B/C approval/hire browser evidence remains open; do not rebuild PRE-06/PRE-07 or the existing V446–V466 interview engine. U09's Fish-only timeout patch remains committed at `d6d44b5...` with targeted provider-path tests; no live Fish Audio request was sent. Current acceptance runs are pending/running after V241 contract, V432 C-layer guard, and transaction-idle browser test repairs. Do not repeat completed code patches; continue only the explicitly open verification/integration gates.

## E. Required release acceptance

- Every PRE-R and applicable PRE-G requirement (including the inherited PRE-G15 candidate lifecycle gate) has one primary owner and explicit cross-dependencies.
- No requirement is considered closed solely because a TypeScript interface, data type, service stub, unit test, source guard or mock exists.
- For each user-facing feature, prove the actual UI path, authoritative command/service execution, domain invariant, state mutation, persistence/readback and recovery.
- Run the complete declared PRE regression set and targeted browser workflows in production build, including at minimum technique authoring/learning/skill use, dual-cultivation multi-participant selection/settlement, faction membership/employment across all three archetypes, profession creation/completion/interview/hire, long-span cruise and archive recovery.
- Validate that player and NPC rules match except explicitly protagonist-only “破格应聘”.
- Validate shared character identity and relationship authority, dual-mode separation and content bans throughout generation, imports, editors, runtime and save/replay.
- Verify full source completeness, not just the generated `dist`; verify all required modules/tests/docs are included in the artifact.
- Every V20.72.0-stage-before preparatory project must be fully runnable, not a leaky decorative scaffold. Later V20.72.0–V20.80.0 content richness must be built on an operational foundation, not on a broken framework.
