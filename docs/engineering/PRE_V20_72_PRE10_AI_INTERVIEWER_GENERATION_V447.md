# PRE-V20.72.0 / PRE-10 — V447 AI interviewer candidate-generation adapter

## Scope

Connects V446's deterministic interviewer-draft schema to the two supported AI providers. This unit produces bounded candidate drafts only and validates them through the global world-content policy and PRE-10 schema.

## Implementation

- Extends the shared `IAiProvider` interface with a typed interviewer-candidate method.
- Implements JSON generation for Gemini through `generateValidatedJson` and OpenAI-compatible models through `makeRequest`.
- Constrains both providers to three adult (18–150), male/female human interviewer drafts. Output fields are limited to index, name, gender, age, interview role, department perspective, profile seed and selection rationale.
- Treats the applicant's interviewer preference as untrusted descriptive data; providers cannot invent CharacterIds, relationships, skills/qualifications, membership, employment, salary, money, items, authority or other world state.
- The AI service validates context before calling the provider and validates generated output against the global content policy and V446's exact candidate validator afterwards.
- V446's deterministic schema now requires integer age 18–150 and tests reject underage candidates even when a provider ignores prompt rules.

## Authority and gameplay boundary

No Character is materialized, no B/C membership or Profession contract is written, no relationships or interviewer permissions are granted, and no cash/items/investment move. Selected-candidate Character creation and full panels remain a separate authoritative work unit. Existing NPC job search/employer review, legacy direct-hire, A/B/C admission, story-mode and erotic-mode dispatch are unchanged.

## Verification

Adds `test:v447-player-job-interviewer-ai-provider` as a provider/interface/application-layer wiring gate. The blocking workflow full TypeScript check compiles both providers against `IAiProvider`.

## Status

`IMPLEMENTED / BLOCKING_CI_PENDING / PRE10_PARTIAL`; this is not the complete PRE-10 interview workflow.
