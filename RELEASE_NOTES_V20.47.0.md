# VN Simulator V20.47.0 Release Notes

## Baseline

Built from the V20.46.0 Windows source-install ZIP attached in the immediately preceding conversation turn. The Library's V20.46.0 folder did not contain the ZIP itself; the preceding-turn source archive was used as the exact baseline. No schema migration was introduced (`SCHEMA_VERSION` remains 28).

## Issue 1 — Initial world generation rejected female character descriptions at the authority-write stage

### Root cause

The V20.46.0 female-description validator used raw substring matching for the comparison markers `像`, `如`, `似`, `仿佛`, and `好比`. This rejected ordinary non-comparative words such as `例如`, `比如`, `如期`, `如实`, `似乎`, and `相似`, even though the rule document prohibits using these words as comparisons/metaphors when describing a woman—not their unrelated lexical occurrences.

The error path `角色权威数据.description` occurs when the confirmed template is applied through `applyConfirmedTemplate` and `sanitizeAndCalculateStats` reaches the authoritative character Store. This happens after the opening response and cultivation-map step, which explains why the UI appeared to fail at “正在解析世界法则...”. It is not evidence that the global animal-character rule is rejecting the character `如`.

A second validation gap was that `assertGeneratedWorldPayload` recognized only a small set of exact gender labels. Some female aliases could pass provider validation and later be canonicalized as female by the character Store, moving the first rejection later than necessary.

### Repair

- Comparison markers are now context-aware. Real female comparisons/metaphors remain rejected, including `她如花似玉`, `面容如画`, `仿佛`, `好比`, `像`, `宛如`, `犹如`, and related forms.
- Ordinary non-comparative uses such as `例如`, `比如`, `如期`, `如实`, `如果`, `似乎`, and `相似` no longer trigger a female-metaphor violation by substring alone.
- Female gender aliases are recognized before authoritative character storage, so provider validation can reject/regenerate at the AI-response boundary rather than waiting until Store write.
- The model-facing global policy prompt now explicitly enumerates high-frequency animal characters including `虎`, `狐`, and the user's other cited examples, and states that the executable character table remains authoritative.
- Female-description validation on character payloads is limited to known female-description fields and designated profile containers. Inventory/equipment/world-item descriptions still receive the global ban scan, but are not misclassified as descriptions of the woman. Female erotic status-card payloads continue to use their dedicated full-content validator.
- The player's confirmed initial-world template is validated before undo-history clearing, AI opening generation, cultivation-map parsing, or world initialization. Invalid templates now fail immediately and cannot start a partial world-initialization attempt.
- Provider retry behavior and fail-closed writes remain intact. No invalid text is sanitized into a valid-looking character record and no prohibited text is silently written.

### Preserved strict rules

- `FORBIDDEN_WORLD_CHARACTERS` and `FORBIDDEN_WORLD_TERMS` remain in force; the executable global ban set was not weakened.
- Animal/non-human/occult/gore/corpse restrictions remain global across all AI string fields and dynamic keys.
- `狐` and `虎` remain global character-level bans.
- `尾` remains female-description-only; it is not a global ban.
- Flowers and ordinary objects remain valid as literal scene/item content; using them as metaphors for a woman remains prohibited.
- Story mode and erotic mode rule files and the dual-mode validator are unchanged.

## Issue 2 — Saved initial-world template had no explicit load action

### Repair

- Added `载入已保存模板` on both the spark/setup page and the editable template page.
- The button restores the saved world, character panel values, factions, cities/map regions, story directives, and spark text from the existing IndexedDB settings record.
- A compatibility normalizer restores older drafts with missing optional fields while preserving unknown/newer fields and ensuring exactly one protagonist selection.
- Session-storage fallback is used only when there is no authoritative IndexedDB snapshot; an older session-only draft cannot overwrite a newer IndexedDB snapshot that intentionally has no template.
- The existing `保存模板` behavior and four-step world-generation flow remain intact.

## Files changed

Functional source files: `domain/worldContentPolicy.ts`, `services/actionHandler.ts`, `components/SetupScreen.tsx`.
Version/launcher metadata and regression tests were updated. No other game subsystem source was changed.

## Verification

- 52/52 individual `test:*` tasks passed after final source edits.
- 166 TypeScript/TSX files scanned: zero syntax diagnostics and zero scanner exceptions.
- Global-ban, female-metaphor, non-comparative lexical, gender-alias, preflight-order, saved-template normalizer, and saved-template load source guards passed.
- Production build and full typecheck could not run because dependencies are not installed and npm registry DNS returned `EAI_AGAIN`; see `V20.47.0-BUILD-LIMITATIONS.log`.
- No live Windows/browser IndexedDB or online AI provider execution was available. Do not interpret source tests as live provider E2E certification.
