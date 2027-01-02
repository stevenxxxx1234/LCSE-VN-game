# PRE-G15 — PRE-scope AI candidate lifecycle and content-governance audit

- Date: 2027-01-02
- Requirement: inherited project-wide context from printed page 17 of `VN Simulator V20.72.0—V20.80.0 阶段详细内容扩展.docx`; it precedes the PRE heading and is not a thirteenth numbered PRE work group.
- Primary owner: PRE-FIX-U10 (cross-unit integration and traceability); contributing owners: U02 (technique candidates), U04 (faction technique canonicalization), U05 (profession-definition candidates).
- Baseline: immutable PRE candidate `a5bd44879be467be25ecdf91e20d69b201fad806b712b432cc66a679b0ca9adf`; audit/fixes remain on `audit/pre-v20.72-final-remediation-20270101`.
- Status: PRE-scope code audit complete; focused Linux candidate-lifecycle preflight and full aggregate acceptance pending.

## Source requirement

The inherited PRE-G15 constraint says AI-generated game content must pass the staged lifecycle:

`PROPOSED → STRUCTURE_VALIDATED → ECONOMY_SIMULATED → RULE_APPROVED → WORLD_ACTIVATED → ACTIVE → DEPRECATED`

AI may propose descriptive/design/narrative fields. Eligibility, production recipes, skill effects, prices, resource requirements and execution rules must come from validated game configuration. AI must not directly write authoritative professions, skills, items or other world facts.

The complete PRE extraction explicitly distinguishes this inherited governance context from the twelve numbered PRE work groups and excludes the full future `WorldEvolutionEngine`, market/production, population/society, maps, travel, governance/warfare and ecology/resource systems from PRE acceptance unless a numbered PRE requirement separately requires them. PRE-G15 therefore applies now as a boundary on the AI proposal surfaces that exist in PRE; it does not authorize building the later full world-evolution engine early.

## Existing PRE candidate paths — no parallel content model

| Candidate path | Proposal boundary | Structure/rule validation | Approval and activation boundary | Evidence |
|---|---|---|---|---|
| Technique editor AI completion | AI returns only ordered `index/name/description` text suggestions; the UI previews editable JSON and does not write the library | `validateTechniqueDefinitionTextSuggestions` rejects extra numeric/effect fields and applies global content policy; canonical technique template retains numeric effects, execution mode and eligibility | Explicit user import writes through the existing canonical library path; generated NPCs can only reference active canonical definitions | V394, V555, V507, V510, V578 |
| Profession-definition AI completion | AI returns only indexed display name/description suggestions; candidates are copied from canonical templates with `lifecycle='proposed'` and `sourceKind='ai-proposal'` | `validateProfessionDefinitionV1`, catalog validation, locked-field checks, uniqueness policy, provenance and source snapshot revalidation preserve skill trees, eligibility, salary/resource policies and numeric mechanics | Explicit user import preserves `proposed`; separate domain activation/qualification/course services own authoritative activation | V474, V516, V517, V518, V563, V564, V584, V585 |
| Generated NPC techniques | AI may select an exact `definitionId + definitionVersion` from the active canonical library; it cannot invent a new definition or numeric effect profile | `canonicalizeGeneratedNpcTechniqueReferences` replaces untrusted text/effect payloads with the exact immutable library snapshot and validates the whole batch before any simulation write | Existing simulation action is the authorized world mutation boundary; invalid/missing references fail closed | V507, V510 |
| Narrative/action proposal | Legacy AI output is projected to an `ActionProposal` with only description, personality-traits text and motivation fields | Proposal schema, known-character identity and strict field allowlist reject assets, inventory, equipment, affinity, skills, relationships, combat stats and other authoritative fields | Existing authorized action/transaction path applies only the approved profile patch | V203 |
| Initial world setup | The player confirms the initial template; AI generates opening narrative/protagonist content, not a new economy/production catalog | Confirmed template and generated response pass `assertGeneratedWorldPayload`, global content policy and dual-mode validation before initialization | `world.initialize` is the authoritative initialization transaction; invalid drafts fail before world state mutation | V247, V241, V242, V245 |

## Mapping the lifecycle without duplicating domain authority

- **PROPOSED:** Technique text suggestions remain in an editable preview; profession definitions are explicitly materialized as `proposed`; narrative updates are typed `ActionProposal` objects.
- **STRUCTURE_VALIDATED:** Existing domain validators check exact candidate shape, template/source identity, canonical skill-tree structure, content bans, known character identity, locked fields, catalog consistency and canonical technique references.
- **ECONOMY_SIMULATED:** Not applicable to the current PRE AI proposal payloads. Technique candidates cannot change numeric effects or resource use; profession candidates cannot change salary policy, eligibility, qualification, skill effects or resource bindings; action proposals cannot change assets/economy; generated NPC techniques inherit canonical numeric snapshots. No current PRE AI proposal is permitted to introduce an economic/production delta requiring simulation. If an AI candidate is later allowed to change prices, recipes, resource requirements, industry output or other economy rules, it must not reuse these descriptive-only paths; it requires the later V20.72+ economy/world-evolution gate.
- **RULE_APPROVED:** Human preview/import/confirmation is explicit; proposal builders never silently activate an AI result. The initial world template is confirmed by the player before `world.initialize`.
- **WORLD_ACTIVATED / ACTIVE:** Existing authoritative domain services and canonical libraries own activation. Simulation NPCs receive only active canonical technique definitions. Profession activation, qualification and course activation remain distinct domain operations.
- **DEPRECATED:** Existing domain-specific `retired`, `unlisted` and reference-aware deletion lifecycles are retained. The project does not flatten profession, technique, item and faction objects into a universal content entity; that would conflict with PRE-G11's explicit requirement to preserve domain-specific object models.

## Scope boundary and non-claims

- This audit does **not** claim that a generic persisted cross-domain content-evolution ledger or a full economy simulation engine already exists.
- It proves that the AI candidate surfaces currently implemented within PRE cannot author the authoritative numeric/economic fields they would otherwise need to simulate; those fields are sourced from validated canonical domain configuration.
- World/faction/venue generation of new industries, recipes, items, market prices, resource chains and population/economic evolution belongs to the later WorldEvolutionEngine stages excluded from PRE by the source crosswalk. These systems must remain explicitly deferred, not implemented as empty PRE shells.
- The twelve numbered PRE requirements remain the delivery scope. PRE-G15 is satisfied for the existing PRE AI candidate surfaces only after the focused and full regression gates below pass.

## Required regression gates

The fast Linux preflight and full acceptance workflow now run the existing, non-duplicated domain tests together:
- `test:domain-v203` — ActionProposal allowlist and no authoritative-field mutation.
- `test:v394-technique-library-ai`, `test:v555-technique-ai-single-and-mode-completion` — technique AI text-only candidate schema and mode/content rules.
- `test:v507-generated-npc-technique-library-gate`, `test:v510-faction-snapshot-technique-definition-bundle`, `test:v578-faction-technique-canonical-catalog` — canonical definition references and pre-write gates.
- `test:v474-profession-ai-proposals`, `test:v516-profession-definition-activation`, `test:v563-profession-erotic-completion`, `test:v564-profession-library-gender-and-ai-ui`, `test:v584-profession-ai-uniqueness-provenance`, `test:v585-profession-ai-multi-template` — proposed-only import, locked source fields, provenance, uniqueness and explicit activation.
- `test:v247-regression`, `test:v241-regression`, `test:v242-launcher`, `test:v245-regression` — global content policy, initial template preflight and dual-mode/launcher boundaries.

No new universal content store or replacement domain lifecycle is introduced. U10 owns the crosswalk and the future handoff; U02/U04/U05 retain their existing canonical owners.

## Test-matrix correction discovered during focused execution

The first expanded fast candidate-lifecycle run `53273777810` passed V203, V247, V394, V507 and V510, then exposed a stale contradictory V555 test assertion. The same V555 test already proved that female-only main cultivation is eligible for erotic *text completion* without a dual-cultivation marker, but a duplicate later assertion expected that same input to be rejected. The correct existing domain rule preserves the distinction: female-only is the broad authoring eligibility flag; dual-cultivation remains a narrower independent marker and is not inferred by text completion.

- PRE-FIX-REGRESSION-04 replaces the contradictory throw assertion with an explicit no-throw assertion.
- No production code or dual-mode rule changed.
- The fast workflow now triggers on every PRE-G15 candidate test file, so future changes cannot silently skip this gate.
- Fresh Linux/Windows matrix reruns are pending at current code checkpoint; full aggregate remains pending.


## Candidate-lifecycle matrix result

- Linux fast preflight run `53275146139`, code/test SHA `aacd6a1d493ed4912bddb719a08114f3cfb5c7588439714893d14fa1ab9348a4`: the full focused PRE-G15 candidate matrix completed successfully (V203, V247, V394, V507, V510, V555, V474, V516, V563, V564, V584, V585), followed by SaveBundle and story browser gates.
- Windows compatibility run `53275052181`, code/test SHA `047cafeaf0382b912248a3208746903b1ca6c1dbce61b0c67a4ac5145ca21d10`: the PRE browser contract fixture step completed successfully, including V247 and the same PRE-G15 candidate-lifecycle matrix. Windows startup/recovery, SaveBundle and story browser gates are continuing.
- No production source changed during the test-contract corrections; all changes in the matrix fixes were test assertions/fixtures or CI wiring. The candidate governance behavior itself remains the pre-existing domain behavior.
- Status: PRE-G15 candidate-lifecycle gate PASS for the current PRE AI proposal surfaces on Linux and Windows. Full aggregate regression, U03, U05/U06 browser acceptance and final package/release gates remain pending; this does not imply overall PRE release acceptance.

