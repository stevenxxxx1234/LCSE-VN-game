# PRE-FIX-REL-08 — Scope PRE-11 book-study assertions to actor/book identity

- Owner: PRE-FIX-REL-08 (integration assertion correction).
- Evidence: CI run 53069544091 passed the V552 canonical book snapshot test and reached the one-year PRE-11 cruise. The world scheduled 18 NPC book-study executions, while the test incorrectly asserted there must be exactly one execution globally.
- Root cause: the test's stated invariant is about one female NPC and her one owned book, but the assertion counted all NPCs across the simulated world. Other NPCs may legitimately study their own owned books during a year-long living-world simulation.
- Repair: record actorCharacterId for every book-study invocation and map persistent book-study memories to their owning character. Assert exactly one invocation, one memory, and one completed task for the target NPC/book pair, and assert every actor/book pair is unique across the entire cruise. No production code or task scheduling semantics changed.
- This preserves the anti-repeat guarantee without suppressing valid autonomous learning by other NPCs.
