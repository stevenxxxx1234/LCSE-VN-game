# PRE-FIX-U05 / V563 — Female-only profession erotic text-completion route

- Canonical owner: PRE-FIX-U05; the female-erotic-reference template remains a locked, human-reviewed reference, not a generation source.
- Added transient completionMode story/erotic to profession AI suggestion seeds; it is not persisted as a game rule.
- Erotic completion is fail-closed: femaleOnly must be true, templateClass must be female-exclusive, and 1–2 validated reference examples are mandatory.
- The reference example's name/description pass the same profession text/global content validation. The reference template itself continues to reject automatic generation.
- Proposal builder now carries the selected text route and reference examples through its second validation pass; AI still returns only displayName and description.
- OpenAI-compatible and Gemini prompts distinguish ordinary and erotic text completion while explicitly preserving the actual story/erotic game-mode boundary, characters, relationships, flags and profession rules.
- Added V563 domain/provider tests and aggregate inclusion of the existing V474 profession AI tests.
- Component UI (female-only checkbox, single-item button, separate story/erotic buttons) is the next U05 unit and is not yet closed.