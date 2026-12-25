# PRE-09/V474 — Bounded AI Profession Definition Proposals

## Unit identity

- Unit: `PRE-09/V474`
- Parent: `40e901ca3613005e90576871148453c3670fcdda87f78a4b333ed1eb20851400`
- Branch: `feature/pre-01-02-technique-progression`
- Purpose: implement the missing AI-assisted profession template proposal flow without granting AI authority over career mechanics or world state.

## Delivered

1. Adds a typed AI proposal contract and a maximum batch size of 20. Each request is tied to an existing non-active profession template and carries its current career track/grade cap, template class, female-only flag, skill subcategories, private-service-presence flag and an optional bounded brief.
2. Both the OpenAI-compatible and Gemini providers implement the same text-only request/response contract. They are instructed that template text is untrusted data, to obey the game's global content policy, and to output exactly one `index`, `displayName`, `description` record for each input.
3. A deterministic local validator rejects malformed batches, missing/duplicate/out-of-range indices, extra AI fields, unchanged/duplicate names, oversized text, forbidden global content and prohibited occupation-domain terms. Provider output is never trusted as a complete Profession Definition.
4. The proposal materializer constructs each candidate by copying its chosen template and changing only the generated display name and description. It remaps skill-node IDs and all internal skill prerequisites, entry requirements, promotion and career-transition skill-node references. Female-only gates, 5/12 career grades, skill rank bounds, qualifications, resources, salary, promotion/retirement, uniqueness metadata and private-service constraints remain template-bound.
5. A cloned world/protagonist-unique template becomes a repeatable proposed template and its unique ability binding is removed; it does not copy or reserve a global unique ability. Existing uniqueness and current-catalog validation run again across the complete proposal batch.
6. The browser editor displays the proposals for human review first. The separate explicit import action writes them through the existing WorldStore bulk command with AI provenance and lifecycle `proposed`; it does not activate a career, award a skill/qualification, assign a service target, change a relationship, generate a job opening, create a contract or switch story/erotic mode.
7. The blank `female-erotic-reference` template remains reserved for controlled human review; the AI batch generator refuses it.

## Protected boundaries

- No AI output field can alter numeric values, career tiers, skill ranks, skill-tree structure, admissions, female-only flags, double-mode data, salary rules, unique-ability claims, private-service constraints or lifecycle activation.
- All returned text passes both the shared world content policy and the profession-specific prohibited-occupation validator. Invalid output is rejected before any state mutation.
- Import uses the existing `createProfessionDefinitionsBulk` → authoritative `commitWorldCommand` → readback path. The AI provider itself has no write authority.
- Existing `types.Profession` employment contracts, the PRE-10 accepted salary receipt/C-layer hiring flow, faction membership, relationships and current mature game mechanics remain unchanged.

## Not claimed

V474 adds AI template text proposals, not a proof that the generated roles are globally balanced or valid as active world careers. Qualification/course/facility/tool/book registries, profession-to-employment-contract evidence binding, unique-ability world reservation and world-evolution activation remain later PRE-09 units. PRE-09 and PRE-01–12 are not yet accepted.

## Verification

- Adds `test:v474-profession-ai-proposals` and a feature-workflow step.
- The test covers request bounds, prompt/context validation, exact response keys, index/order checks, banned content, title uniqueness, 5/12 track preservation, node/reference remapping, female-only/private-service inheritance, uniqueness reset, non-active proposal lifecycle and provider/UI/store authority boundaries.
- A post-push review tightened the two negative fixtures so they reach their intended validation branches: the unchanged-name fixture now uses unique, correctly ordered indices, and the catalog-name-collision fixture passes the explicitly named existing catalog fixture array.
- The feature workflow continues to run strict TypeScript, production build and all existing PRE-01–12 plus technique/NPC/mode/persistence regression checks.


## V474 negative-content test repair

The complete workflow reached V474 after strict TypeScript/build and prior PRE tests passed. A negative test supplied a banned animal-training description shorter than the validator's 20-character minimum, so the length gate fired before the global-content gate. The fixture now uses a sufficiently long description to assert the intended global/profession content prohibition. No production validation rule was weakened.
