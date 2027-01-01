# PRE-FIX-U02 / V575 — Keep erotic description routing separate from dual-cultivation gameplay flags

- Owner: PRE-FIX-U02/V555 follow-up; no duplicate authoring subsystem.
- Source: `VN Simulator V20.72.0—V20.80.0 阶段详细内容扩展.docx`, PRE page 22 (female-only main cultivation may select the erotic-description completion path) and page 25 (female NPC insight-created main cultivation specifically receives a dual marker).
- Defect: V555's route validator required `dualCultivation=true` for every erotic route, and the UI inferred that marker from `completionMode==='erotic'`. This conflated a text-generation route with an authoritative gameplay flag and incorrectly blocked/rewrote female-only main-heart definitions.
- Repair: female-only main-heart may use the erotic text route regardless of its pre-existing dual marker. Auxiliary dual and secret-art dual routes still require the dual marker. Choosing erotic completion sets only the female-only preview flag when needed; it never sets dual-cultivation. Batch completion preserves the same distinction. Provider prompts prohibit AI from inferring or changing the marker.
- Regression: V555 covers female-only main heart with no dual marker, required markers for auxiliary/secret dual branches, route prompts, and preview-only writes.
- No change to main-heart effect scope (self-cultivation only), active combat skills, dual-mode entrances, or scene mechanics.
- Acceptance: targeted V555, full CI and browser route test remain pending.
