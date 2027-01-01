# PRE-FIX-REL-10 — V241 shared adapter source-contract matcher

- Date: 2027-01-01
- Unit: PRE-FIX-REL-10
- Evidence: acceptance run 53149438606 completed with TypeScript and production build passing, then the full regression suite failed in `tests/v241-regression.test.mjs:45`.
- Root cause: the source-contract test required the exact token sequence `createInitialGamePayload(gameData`. The OpenAI-compatible provider correctly calls the generic typed adapter as `createInitialGamePayload<Omit<...>, Character>( gameData as ... )`; the Gemini provider calls the same adapter with `gameData`. The test regex rejected a valid generic TypeScript invocation and therefore produced a false failure.
- Repair: matcher now checks for the shared adapter name followed within a bounded source window by the current method's `gameData` variable. This accommodates a typed generic invocation without weakening the requirement that the provider uses the shared initial-payload adapter and its own generated payload.
- Production files unchanged. No gameplay, initial character, dual-mode, relationship, content-policy, save, or world-simulation semantics changed.
- Validation: pending fresh full acceptance workflow. This report does not claim stage acceptance.
