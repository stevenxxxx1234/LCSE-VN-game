# PRE-03/V550 — Initial protagonist technique bootstrap into the canonical world library

Date: 2026-12-31

## Unit identity and non-duplication

- Requirement: PRE-03, “功法库及功法编辑” and PRE-01/02 technique runtime contracts in the V20.72.0 pre-stage specification.
- Unit: `PRE-03/V550`.
- This closes the audited gap where the opening AI response could include protagonist technique skills but those rows were stored on the character without matching immutable `TechniqueDefinitionRecord` entries.
- It reuses the existing technique templates, library, definition builder, canonical reference validator and `world.initialize` command. No parallel technique library, runtime progression engine or second acquisition system is introduced.

## Authoritative flow

1. Both OpenAI-compatible and Gemini opening prompts describe technique rows as candidates only: registered category/subcategory, descriptive identity, potential/quality and explicit active-combat channel where required. The model must not provide definition pointers or numeric runtime/effect payloads.
2. `buildInitialProtagonistTechniqueBootstrap` validates the candidate rows before world mutation. It preserves non-technique skills; each technique is materialized through the existing deterministic template definition builder with `source: world`.
3. Runtime rank starts at 1, mastery realm at 1, proficiency/current EP/uses/credited use count at zero. Potential tier remains separate and is bounded by the existing 1–12 rule. Numeric effect profiles are rebuilt from the immutable definition, not trusted from the AI.
4. The bootstrap rejects malformed/unsupported rows, duplicate IDs, AI-supplied definition references, missing active-combat channel, protagonist dual/female-NPC-only skills and male-protagonist female-only skills.
5. `startGame` computes the bootstrap before authoritative world mutation. After `useWorldStore.reset()`, it imports all initial definitions through `importTechniqueDefinitionSnapshots` before writing the protagonist/template characters, inside the existing atomic `world.initialize` command. Definition IDs are recorded in command parameters and the mutation result.
6. The existing book, insight, NPC generation, faction snapshot and save paths continue using their existing canonical library mechanisms. The shared `AbilityRecord` now carries the `techniqueEffectKind` projection from the canonical effect profile, and the NPC/protagonist canonicalizer hydrates it from the immutable definition; this closes the reference mismatch exposed by the first real-browser run without changing effect values.

## Compatibility and protected rules

- Existing saved skills and legacy migration paths are unchanged.
- Existing non-technique skills remain in the protagonist skill list.
- Female-only and female-NPC-only/dual-cultivation rules remain strict; the bootstrap cannot grant protagonist access to female-NPC-only content.
- No changes to the dual-mode validator, content policy, relationship SSOT, NPC simulation, world time, or mature-mode rules.

## Strict TypeScript gate follow-up

- Full PRE Run #1519 (`52857146542`, HEAD `a3859f3`) stopped at the repository-wide TypeScript check before any V550/V551 test steps. It reported only the initial-candidate map inference in this helper: the prepared row was inferred as `{ id: string }` and the fallback raw row as `{}`, so definition-reference/potential fields were not visible to the compiler. The real Chromium runtime test had already passed; this was a strict static typing gap, not a runtime failure.
- Commit `eedef9a6f095046c749f9655e8084777bf8a7da408e7d6fe481b8c98c518d3e4` explicitly types prepared rows and the raw lookup as `Record<string, unknown>` with an ID. Full PRE Run #1520 (`52857442253`, HEAD `eedef9a6`) is now running with the corrected types; Browser Run #85 (`52857442224`, HEAD `eedef9a6`) completed successfully: V545 preflight (step 5), B01 recovery (step 12), V550 opening-world bootstrap (step 13), B02 3,600-scene SaveBundle/tamper rejection and V549 backup restore (step 14) all passed. Full PRE Run #1520 (`52857442253`) has passed repository-wide TypeScript and is progressing through the regression matrix (step 22). Close only after #1520 passes full TypeScript, the dedicated V550 step and all later gates.

## Tests and CI

- Unit/integration contract: `tests/v550-initial-protagonist-technique-bootstrap.test.mjs`.
- Real Chromium opening-world readback: `tests/browser/prestage-initial-technique-bootstrap.mjs`; it intercepts the opening AI transport, calls production `startGame`, and verifies the protagonist's linked definition in the actual WorldStore library and the deterministic runtime/effect values.
- Production helper: `domain/initialTechniqueBootstrapRules.ts`.
- Definition builder eligibility preservation: `domain/techniqueInsightDefinitionRules.ts`.
- World initialization integration: `services/actionHandler.ts`.
- Provider candidate contract: `services/openAICompatibleProvider.ts`, `services/geminiProvider.ts`.
- Runner: `npm run test:v550-initial-protagonist-technique-bootstrap`; wired as a dedicated step before PRE-11 long-span cruise in `.github/workflows/verify-pre-01-02-technique.yml`, and included in the artifact.
- Browser runner: added as a dedicated step in `.github/workflows/prestage-browser-acceptance.yml`.
- **Status: IMPLEMENTED / UNIT_PREFLIGHT_VERIFIED / BROWSER_RUNTIME_VERIFIED / FULL_TYPECHECK_VERIFIED / FULL_PRE_CI_PENDING.** Chromium Browser Run #85 (`52857442224`, HEAD `eedef9a6f095046c749f9655e8084777bf8a7da408e7d6fe481b8c98c518d3e4`) passed (Runs #80/#81 also passed). Its log confirms one opening AI fixture call, one cultivation-map fixture call, one authoritative WorldStore technique definition, the protagonist reference, runtime tier 1, potential tier 4 and zero initial proficiency. The dedicated V550 Full PRE test remains pending in Run #1518.
