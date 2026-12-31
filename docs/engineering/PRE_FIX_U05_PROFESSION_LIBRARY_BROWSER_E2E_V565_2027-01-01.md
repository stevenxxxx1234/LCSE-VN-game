# PRE-FIX-U05 / V565 — Browser proof for profession AI completion routes

- Extended the real-browser opening-world fixture to mount the production ProfessionDefinitionLibraryPanel after world.initialize.
- Mocked only the external AI transport; the production editor, AI service, provider prompt parsing, proposal validator, builder, store import and lifecycle remain real.
- Browser checks: generic-template female-only checkbox; single story-path preview; no library mutation before explicit import; erotic-path request includes the locked human-reviewed reference example; explicit import persists a female-exclusive proposed definition with female-only entry eligibility; two-item erotic batch; ordinary non-female story-path preview.
- The browser test also confirms the AI output is imported only as proposed, not activated and not granted as a job/contract.
- The expanded workflow already runs prestage-initial-technique-bootstrap.mjs, so this adds no duplicate workflow entry.