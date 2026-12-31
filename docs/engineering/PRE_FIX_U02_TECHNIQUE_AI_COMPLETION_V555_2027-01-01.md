# PRE-FIX-U02 / V555 — Single-item and mode-routed technique AI completion

- Engineering owner: PRE-FIX-U02 (existing canonical owner; no parallel unit)
- Source anchors: VN Simulator V20.72.0—V20.80.0 阶段详细内容扩展.docx, PRE pages 21–22 and 27–28.
- Baseline: immutable PRE candidate a5bd44879be467be25ecdf91e20d69b201fad806b712b432cc66a679b0ca9adf.

## Reproduced gaps

1. The editor exposed only a bulk JSON text-completion action; a single definition could not be completed in-place.
2. The AI prompt had no explicit per-candidate story/erotic route for female-only main-heart, auxiliary dual-cultivation and secret-art dual-cultivation candidates.
3. Batch completion did not deterministically set the dual marker for an erotic-completed female-only main-heart candidate.

## Repair

- Added a transient story | erotic completion route to the AI suggestion seed; it is not persisted as a game field.
- Added deterministic eligibility: only female-only technique/主修心法, technique/辅助功法 + dualCultivation, and secret_art/双修 can use erotic completion. The deterministic dual marker is required before provider invocation.
- Added single-definition editor completion that fills only name/description. The player reviews/edits and explicitly saves through the existing canonical write path.
- Added story and auto-routed batch completion. Eligible female-only branches use the erotic route only in auto mode; all other branches remain story mode.
- Erotic completion deterministically sets female-only, dual-cultivation and female-NPC-only flags in the editable batch preview; AI never authors flags or numeric rules.
- Both OpenAI-compatible and Gemini prompts distinguish story/erotic routes; Gemini receives the existing global content-policy prompt and application validation remains mandatory.
- No numeric profile, template identity, effect scope, combat rule, eligibility, world fact, dual-mode entrance or content-ban rule is generated or modified by AI.

## Regression

- Added test:v555-technique-ai-single-and-mode-completion to the aggregate suite, together with the existing V394/V404 technique AI tests.
- Tests cover allowed/disallowed branches, mandatory dual marker, invalid route rejection, provider prompts, preview-only single completion, batch routing and global content policy.
- Full typecheck/build and full regression/browser acceptance remain pending.

## Remaining closure

- U02 remains open until browser interaction proves single-item completion, review-before-save, batch completion and route gating in the actual application.
- Automatic/system-generated technique candidates still require a full route audit.
- Full TypeScript CI exposed that bulk-import candidates intentionally permit an omitted femaleOnly field; the deterministic eligibility helper now accepts an optional flag and treats omission as non-female-only. This preserves the parser's optional legacy input contract and keeps erotic routing fail-closed.

- The V555 source guard now matches the exact shared provider prompt wording for the no-numeric-authority boundary; this changes only the test assertion, not the prompt or application behavior.
